# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

import asyncio
import json
import os
import sqlite3
import sys
import time
from pathlib import Path
from typing import Any

from .security import sanitize_env

_STREAM_LIMIT = 16 * 1024 * 1024  # 16 MiB to accommodate matplotlib PNG plots
_IDLE_TTL_SECONDS = 1800.0  # Evict idle kernels after 30 minutes


def _split_sql_statements(sql: str) -> list[str]:
    stmts: list[str] = []
    buf = ""
    for ch in sql:
        buf += ch
        if ch == ";" and sqlite3.complete_statement(buf):
            cleaned = buf.strip()
            if cleaned:
                stmts.append(cleaned)
            buf = ""
    if buf.strip():
        stmts.append(buf.strip())
    return stmts


def _format_sql_table(headers: list[str], rows: list[tuple[Any, ...]]) -> str:
    str_rows = [[("NULL" if v is None else str(v)) for v in r] for r in rows]
    widths = [len(h) for h in headers]
    for r in str_rows:
        for i, cell in enumerate(r):
            if i < len(widths):
                widths[i] = max(widths[i], len(cell))
    header_line = " | ".join(h.ljust(widths[i]) for i, h in enumerate(headers))
    sep_line = "-+-".join("-" * w for w in widths)
    body_lines = [
        " | ".join(cell.ljust(widths[i]) for i, cell in enumerate(r))
        for r in str_rows
    ]
    return "\n".join([header_line, sep_line, *body_lines])


class KernelSession:
    def __init__(self, key: str, workspace_dir: Path) -> None:
        self.key = key
        self.workspace_dir = workspace_dir
        self.proc: asyncio.subprocess.Process | None = None
        self.active_shell_procs: set[asyncio.subprocess.Process] = set()
        self.sql_conn: sqlite3.Connection | None = None
        self.lock = asyncio.Lock()
        self.last_env: list[dict[str, Any]] = []
        self.last_used = time.monotonic()

    async def _terminate_proc(self, proc: asyncio.subprocess.Process) -> None:
        if proc.returncode is None:
            try:
                import signal
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            except Exception:
                proc.kill()
            try:
                await proc.wait()
            except Exception:
                pass

    async def _ensure_python_worker(self) -> asyncio.subprocess.Process:
        if self.proc is not None and self.proc.returncode is None:
            return self.proc

        runner_root = Path(__file__).resolve().parent.parent
        env = sanitize_env(self.workspace_dir)
        existing_py = env.get("PYTHONPATH", "")
        env["PYTHONPATH"] = (
            f"{runner_root}{os.pathsep}{existing_py}"
            if existing_py
            else str(runner_root)
        )

        def _apply_limits() -> None:
            try:
                import resource
                resource.setrlimit(resource.RLIMIT_FSIZE, (256 * 1024 * 1024, 256 * 1024 * 1024))
                mem_mb = int(os.environ.get("RUNNER_MAX_MEM_MB", "2048") or "2048")
                if mem_mb > 0:
                    mem_bytes = mem_mb * 1024 * 1024
                    resource.setrlimit(resource.RLIMIT_DATA, (mem_bytes, mem_bytes))
                max_nproc = int(os.environ.get("RUNNER_MAX_NPROC", "0") or "0")
                if max_nproc > 0:
                    resource.setrlimit(resource.RLIMIT_NPROC, (max_nproc, max_nproc))
            except Exception:
                pass

        self.proc = await asyncio.create_subprocess_exec(
            sys.executable,
            "-u",
            "-m",
            "app.py_worker",
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            limit=_STREAM_LIMIT,
            cwd=str(self.workspace_dir),
            start_new_session=True,
            env=env,
            preexec_fn=_apply_limits,
        )
        return self.proc

    async def restart(self) -> None:
        shell_procs = list(self.active_shell_procs)
        self.active_shell_procs.clear()
        for sp in shell_procs:
            await self._terminate_proc(sp)
        async with self.lock:
            if self.proc is not None:
                await self._terminate_proc(self.proc)
            self.proc = None
            if self.sql_conn is not None:
                try:
                    self.sql_conn.close()
                except Exception:
                    pass
                self.sql_conn = None
            self.last_env = []
            self.last_used = time.monotonic()

    async def execute_python(self, code: str, timeout_ms: int) -> dict[str, Any]:
        started = time.monotonic()
        self.last_used = started
        async with self.lock:
            proc = await self._ensure_python_worker()
            assert proc.stdin is not None and proc.stdout is not None
            payload = json.dumps({"op": "exec", "code": code}) + "\n"
            proc.stdin.write(payload.encode("utf-8"))
            await proc.stdin.drain()

            try:
                raw_line = await asyncio.wait_for(
                    proc.stdout.readline(), timeout=max(0.1, timeout_ms / 1000.0)
                )
            except (asyncio.TimeoutError, ValueError) as exc:
                await self._terminate_proc(proc)
                self.proc = None
                err_msg = (
                    f"Execution timed out after {timeout_ms} ms"
                    if isinstance(exc, asyncio.TimeoutError)
                    else "Execution output exceeded maximum buffer limit"
                )
                return {
                    "ok": False,
                    "stdout": "",
                    "stderr": err_msg,
                    "plots": [],
                    "env": self.last_env,
                    "durationMs": int((time.monotonic() - started) * 1000),
                }

            if not raw_line:
                self.proc = None
                return {
                    "ok": False,
                    "stdout": "",
                    "stderr": "Python worker terminated unexpectedly",
                    "plots": [],
                    "env": self.last_env,
                    "durationMs": int((time.monotonic() - started) * 1000),
                }

            try:
                result = json.loads(raw_line.decode("utf-8"))
            except json.JSONDecodeError:
                await self._terminate_proc(proc)
                self.proc = None
                return {
                    "ok": False,
                    "stdout": "",
                    "stderr": "Python worker emitted malformed protocol output and was restarted",
                    "plots": [],
                    "env": self.last_env,
                    "durationMs": int((time.monotonic() - started) * 1000),
                }

            self.last_env = result.get("env", [])
            result["durationMs"] = int((time.monotonic() - started) * 1000)
            return result

    async def inspect_python_dataframe(
        self,
        var_name: str,
        row_offset: int = 0,
        row_limit: int = 100,
        col_offset: int = 0,
        col_limit: int = 50,
        sort_by: str | None = None,
        sort_dir: str = "asc",
        search: str | None = None,
    ) -> dict[str, Any]:
        self.last_used = time.monotonic()
        async with self.lock:
            if self.proc is None or self.proc.returncode is not None:
                return {"ok": False, "error": "No active Python session for this workspace"}
            assert self.proc.stdin is not None and self.proc.stdout is not None
            req: dict[str, Any] = {
                "op": "inspect",
                "varName": var_name,
                "rowOffset": row_offset,
                "rowLimit": row_limit,
                "colOffset": col_offset,
                "colLimit": col_limit,
                "sortDir": sort_dir,
            }
            if sort_by:
                req["sortBy"] = sort_by
            if search:
                req["search"] = search
            self.proc.stdin.write((json.dumps(req) + "\n").encode("utf-8"))
            await self.proc.stdin.drain()
            try:
                raw_line = await asyncio.wait_for(self.proc.stdout.readline(), timeout=15.0)
            except asyncio.TimeoutError:
                return {"ok": False, "error": "DataFrame inspection timed out after 15s"}
            if not raw_line:
                return {"ok": False, "error": "Python worker terminated during inspection"}
            try:
                return json.loads(raw_line.decode("utf-8"))
            except (json.JSONDecodeError, ValueError) as exc:
                return {"ok": False, "error": f"Invalid inspection response: {exc}"}

    async def execute_sql(self, code: str, timeout_ms: int) -> dict[str, Any]:
        started = time.monotonic()
        self.last_used = started
        async with self.lock:
            if self.sql_conn is None:
                self.sql_conn = sqlite3.connect(":memory:", check_same_thread=False)

                def _sqlite_authorizer(action: int, arg1: str | None, arg2: str | None, db_name: str | None, trigger: str | None) -> int:
                    if action in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH):
                        return sqlite3.SQLITE_DENY
                    if action == sqlite3.SQLITE_PRAGMA:
                        pragma_name = (arg1 or "").lower()
                        if pragma_name not in {"table_info", "table_list", "pragma_list"} or arg2 is not None:
                            return sqlite3.SQLITE_DENY
                    return sqlite3.SQLITE_OK

                self.sql_conn.set_authorizer(_sqlite_authorizer)

            conn = self.sql_conn

            def _run_sql() -> tuple[bool, str, str]:
                outputs: list[str] = []
                try:
                    cur = conn.cursor()
                    stmts = _split_sql_statements(code)
                    for stmt in stmts:
                        cur.execute(stmt)
                        if cur.description:
                            headers = [d[0] for d in cur.description]
                            rows = cur.fetchall()
                            outputs.append(_format_sql_table(headers, rows))
                            outputs.append(f"({len(rows)} row{'s' if len(rows) != 1 else ''})")
                        elif cur.rowcount >= 0:
                            outputs.append(f"OK ({cur.rowcount} rows affected)")
                    conn.commit()
                    return True, "\n".join(outputs) + ("\n" if outputs else ""), ""
                except Exception as exc:
                    return False, "\n".join(outputs), str(exc)

            try:
                ok, stdout, stderr = await asyncio.wait_for(
                    asyncio.to_thread(_run_sql), timeout=max(0.1, timeout_ms / 1000.0)
                )
            except asyncio.TimeoutError:
                conn.interrupt()
                ok = False
                stdout = ""
                stderr = f"SQL execution timed out after {timeout_ms} ms"

            return {
                "ok": ok,
                "stdout": stdout,
                "stderr": stderr,
                "plots": [],
                "env": self.last_env,
                "durationMs": int((time.monotonic() - started) * 1000),
            }

    async def execute_shell(
        self, engine: str, code: str, timeout_ms: int
    ) -> dict[str, Any]:
        started = time.monotonic()
        self.last_used = started
        env = sanitize_env(self.workspace_dir)
        if engine == "bash":
            cmd = ["bash", "-c", code]
        elif engine == "julia":
            cmd = ["julia", "-e", code]
        else:
            cmd = ["Rscript", "-e", code]
        proc: asyncio.subprocess.Process | None = None
        def _apply_shell_limits() -> None:
            try:
                import resource
                resource.setrlimit(resource.RLIMIT_CPU, (max(5, int(timeout_ms / 1000) + 5), max(5, int(timeout_ms / 1000) + 5)))
                resource.setrlimit(resource.RLIMIT_FSIZE, (256 * 1024 * 1024, 256 * 1024 * 1024))
            except Exception:
                pass

        try:
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                limit=_STREAM_LIMIT,
                cwd=str(self.workspace_dir),
                env=env,
                start_new_session=True,
                preexec_fn=_apply_shell_limits,
            )
            self.active_shell_procs.add(proc)
            stdout_b, stderr_b = await asyncio.wait_for(
                proc.communicate(), timeout=max(0.1, timeout_ms / 1000.0)
            )
            stdout_str = stdout_b.decode("utf-8", errors="replace")
            stderr_str = stderr_b.decode("utf-8", errors="replace")
            if len(stdout_str) > 1_000_000:
                stdout_str = stdout_str[:1_000_000] + "\n...[output truncated]"
            if len(stderr_str) > 1_000_000:
                stderr_str = stderr_str[:1_000_000] + "\n...[output truncated]"
            return {
                "ok": proc.returncode == 0,
                "stdout": stdout_str,
                "stderr": stderr_str,
                "plots": [],
                "env": self.last_env,
                "durationMs": int((time.monotonic() - started) * 1000),
            }
        except asyncio.TimeoutError:
            if proc is not None:
                await self._terminate_proc(proc)
            return {
                "ok": False,
                "stdout": "",
                "stderr": f"Execution timed out after {timeout_ms} ms",
                "plots": [],
                "env": self.last_env,
                "durationMs": int((time.monotonic() - started) * 1000),
            }
        except FileNotFoundError as exc:
            return {
                "ok": False,
                "stdout": "",
                "stderr": f"Runtime not available: {exc}",
                "plots": [],
                "env": self.last_env,
                "durationMs": int((time.monotonic() - started) * 1000),
            }
        finally:
            if proc is not None:
                self.active_shell_procs.discard(proc)


class SessionManager:
    def __init__(self) -> None:
        self._sessions: dict[str, KernelSession] = {}

    def get(self, key: str) -> KernelSession | None:
        return self._sessions.get(key)

    async def prune_idle(self) -> None:
        now = time.monotonic()
        stale_keys = [
            k
            for k, s in self._sessions.items()
            if now - s.last_used > _IDLE_TTL_SECONDS
        ]
        for k in stale_keys:
            session = self._sessions.pop(k, None)
            if session is not None:
                await session.restart()

    def get_or_create(self, key: str, workspace_dir: Path) -> KernelSession:
        session = self._sessions.get(key)
        if session is None:
            session = KernelSession(key, workspace_dir)
            self._sessions[key] = session
        session.last_used = time.monotonic()
        return session

    async def restart(self, key: str) -> None:
        session = self._sessions.get(key)
        if session is not None:
            await session.restart()

    async def close_all(self) -> None:
        for session in list(self._sessions.values()):
            await session.restart()
        self._sessions.clear()
