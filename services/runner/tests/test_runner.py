# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app


def test_runner_security_stateful_exec_timeout_and_export(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.setenv("WORKSPACES_ROOT", str(tmp_path))
    monkeypatch.setenv("RUNNER_SHARED_SECRET", "unit-test-secret")

    headers = {"X-Runner-Secret": "unit-test-secret"}
    with TestClient(app) as client:
        # Missing secret -> 403
        unauth = client.post(
            "/execute",
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "print(1)",
            },
        )
        assert unauth.status_code == 403

        # Stateful Python execution
        r1 = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "answer = 41",
            },
        )
        assert r1.status_code == 200
        assert r1.json()["ok"] is True

        r2 = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "print(answer + 1)",
            },
        )
        assert r2.status_code == 200
        assert r2.json()["stdout"].strip() == "42"

        # Environment inspection
        env_resp = client.get(
            "/environment",
            headers=headers,
            params={"sessionKey": "ws-1:shared"},
        )
        assert env_resp.status_code == 200
        names = [v["name"] for v in env_resp.json()["variables"]]
        assert "answer" in names

        # Restart clears state
        rst = client.post(
            "/restart",
            headers=headers,
            json={"sessionKey": "ws-1:shared"},
        )
        assert rst.status_code == 200

        r3 = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "print(answer)",
            },
        )
        assert r3.json()["ok"] is False
        assert "NameError" in r3.json()["stderr"]

        # Timeout enforcement
        r_timeout = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "python",
                "code": "while True: pass",
                "timeoutMs": 300,
            },
        )
        assert r_timeout.status_code == 200
        assert r_timeout.json()["ok"] is False
        assert "timed out" in r_timeout.json()["stderr"].lower()

        # Export & path traversal check
        ws_dir = tmp_path / "ws-1"
        ws_dir.mkdir(parents=True, exist_ok=True)
        (ws_dir / "doc.qmd").write_text("# Title\n\nHello **world**.\n", encoding="utf-8")

        exp_ok = client.post(
            "/export",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "sourcePath": "doc.qmd",
                "format": "html",
                "includeProvenance": True,
            },
        )
        assert exp_ok.status_code == 200
        assert exp_ok.json()["outputRelPath"] == ".imladris_exports/doc.html"
        assert (ws_dir / ".imladris_exports/doc.html").is_file()

        exp_bad = client.post(
            "/export",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "sourcePath": "../../etc/passwd",
                "format": "html",
            },
        )
        assert exp_bad.status_code == 400

        # Env allowlist strips host secrets (including arbitrary API keys)
        monkeypatch.setenv("GEMINI_API_KEY", "secret-should-not-leak")
        r_env = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:envtest",
                "engine": "python",
                "code": "import os; print(os.environ.get('GEMINI_API_KEY', 'STRIPPED'), os.environ.get('RUNNER_SHARED_SECRET', 'STRIPPED'))",
            },
        )
        assert r_env.status_code == 200
        assert r_env.json()["stdout"].strip() == "STRIPPED STRIPPED"

        # Large (>100KB) stdout does not crash 64KB readline limit
        r_big = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:envtest",
                "engine": "python",
                "code": "print('A' * 120000)",
            },
        )
        assert r_big.status_code == 200
        assert r_big.json()["ok"] is True
        assert len(r_big.json()["stdout"].strip()) == 120000

        # SQL engine execution (stateful in-memory SQLite per session)
        r_sql = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:sqltest",
                "engine": "sql",
                "code": (
                    "CREATE TABLE cohort (id INTEGER, arm TEXT, score REAL);"
                    "INSERT INTO cohort VALUES (1, 'treat', 9.5), (2, 'ctrl', 6.2);"
                    "SELECT arm, score FROM cohort ORDER BY score DESC;"
                ),
            },
        )
        assert r_sql.status_code == 200
        assert r_sql.json()["ok"] is True
        assert "treat" in r_sql.json()["stdout"]
        assert "9.5" in r_sql.json()["stdout"]

        # Inspect DataFrame endpoint (works with list-of-dicts and pandas/polars/numpy/AnnData)
        r_df_setup = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:dftest",
                "engine": "python",
                "code": (
                    "cohort_rows = [\n"
                    "  {'gene': 'TP53', 'log2fc': 2.4, 'padj': 0.001},\n"
                    "  {'gene': 'BRCA1', 'log2fc': -1.8, 'padj': 0.02},\n"
                    "  {'gene': 'EGFR', 'log2fc': 3.1, 'padj': 0.0001},\n"
                    "]\n"
                ),
            },
        )
        assert r_df_setup.status_code == 200
        assert r_df_setup.json()["ok"] is True

        r_inspect = client.post(
            "/inspect-dataframe",
            headers=headers,
            json={
                "sessionKey": "ws-1:dftest",
                "varName": "cohort_rows",
                "sortBy": "log2fc",
                "sortDir": "desc",
                "rowLimit": 2,
            },
        )
        assert r_inspect.status_code == 200
        page = r_inspect.json()
        assert page["format"] == "dataframe"
        assert page["columns"] == ["gene", "log2fc", "padj"]
        assert page["totalRows"] == 3
        assert len(page["rows"]) == 2
        assert page["rows"][0][0] == "EGFR"

        # ODP presentation export
        (ws_dir / "deck.md").write_text("# Slide 1\n\nIntro\n\n---\n\n# Slide 2\n\nResults\n", encoding="utf-8")
        exp_odp = client.post(
            "/export",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "sourcePath": "deck.md",
                "format": "odp",
                "includeProvenance": True,
            },
        )
        assert exp_odp.status_code == 200
        assert exp_odp.json()["outputRelPath"] == ".imladris_exports/deck.odp"
        assert (ws_dir / ".imladris_exports/deck.odp").is_file()

        # Fast-path DataFrame inspect (no sort/search) returns valid page shape
        r_fast = client.post(
            "/inspect-dataframe",
            headers=headers,
            json={
                "sessionKey": "ws-1:dftest",
                "varName": "cohort_rows",
                "rowLimit": 2,
            },
        )
        assert r_fast.status_code == 200
        fast_page = r_fast.json()
        assert fast_page["format"] == "dataframe"
        assert fast_page["totalRows"] == 3
        assert len(fast_page["rows"]) == 2

        # SQLite ATTACH must be denied by authorizer
        r_sql_attach = client.post(
            "/execute",
            headers=headers,
            json={
                "workspaceId": "ws-1",
                "sessionKey": "ws-1:shared",
                "engine": "sql",
                "code": "ATTACH DATABASE ':memory:' AS stolen;",
            },
        )
        assert r_sql_attach.status_code == 200
        assert r_sql_attach.json()["ok"] is False


def test_exporter_subprocess_limits_killpg_lo_profile_and_tmp_cleanup(
    tmp_path: Path, monkeypatch
) -> None:
    import asyncio
    import signal
    import pytest
    from fastapi import HTTPException
    from app import exporter

    ws_dir = tmp_path / "ws-exp"
    ws_dir.mkdir(parents=True, exist_ok=True)
    src = ws_dir / "slides.md"
    src.write_text("# Slide 1\n\nBody\n", encoding="utf-8")

    monkeypatch.setattr(
        exporter.shutil,
        "which",
        lambda name: f"/usr/bin/{name}" if name in ("pandoc", "soffice") else None,
    )

    calls: list[tuple[tuple, dict]] = []
    killed_pg: list[tuple[int, int]] = []

    class FakeProc:
        def __init__(self, pid: int, on_communicate=None) -> None:
            self.pid = pid
            self.returncode = 0
            self.killed = False
            self._on_communicate = on_communicate

        async def communicate(self):
            if self._on_communicate:
                return await self._on_communicate()
            return (b"", b"")

        def kill(self) -> None:
            self.killed = True

        async def wait(self) -> int:
            return -9

    # 1. ODP success path: verifies isolated lo_profile, start_new_session, preexec_fn, tmp_pptx cleanup
    async def fake_exec_ok(*cmd, **kwargs):
        calls.append((cmd, kwargs))
        if cmd[0] == "/usr/bin/pandoc":
            out_file = Path(cmd[cmd.index("-o") + 1])
            out_file.write_bytes(b"fake-pptx")
            return FakeProc(101)
        if cmd[0] == "/usr/bin/soffice":
            outdir = Path(cmd[cmd.index("--outdir") + 1])
            (outdir / "slides.tmp.odp").write_bytes(b"fake-odp")
            return FakeProc(102)
        raise AssertionError(f"Unexpected cmd: {cmd}")

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec_ok)
    res = asyncio.run(exporter.export_document(ws_dir, "slides.md", "odp", False, []))
    assert res["outputRelPath"] == ".imladris_exports/slides.odp"
    assert len(calls) == 2
    for _, kw in calls:
        assert kw.get("start_new_session") is True
        assert callable(kw.get("preexec_fn"))
    soffice_cmd = calls[1][0]
    expected_profile = (ws_dir / ".imladris_tmp" / "lo_profile").resolve().as_uri()
    assert f"-env:UserInstallation={expected_profile}" in soffice_cmd
    assert not (ws_dir / ".imladris_exports" / "slides.tmp.pptx").exists()

    # 2. ODP timeout path: verifies killpg called and tmp_pptx cleaned up
    async def hang():
        raise asyncio.TimeoutError

    fake_p1 = FakeProc(201, on_communicate=hang)

    async def fake_exec_timeout(*cmd, **kwargs):
        out_file = Path(cmd[cmd.index("-o") + 1])
        out_file.write_bytes(b"partial-pptx")
        return fake_p1

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec_timeout)
    monkeypatch.setattr(exporter.os, "killpg", lambda pid, sig: killed_pg.append((pid, sig)))
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(exporter.export_document(ws_dir, "slides.md", "odp", False, []))
    assert exc_info.value.status_code == 504
    assert (201, signal.SIGKILL) in killed_pg
    assert not (ws_dir / ".imladris_exports" / "slides.tmp.pptx").exists()

    # 3. Fallback pandoc timeout with ProcessLookupError falls back to proc.kill()
    fake_pandoc = FakeProc(301, on_communicate=hang)
    pandoc_kwargs: list[dict] = []

    async def fake_exec_pandoc_timeout(*cmd, **kwargs):
        pandoc_kwargs.append(kwargs)
        return fake_pandoc

    def raise_pl_error(pid, sig):
        raise ProcessLookupError

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec_pandoc_timeout)
    monkeypatch.setattr(exporter.os, "killpg", raise_pl_error)
    with pytest.raises(HTTPException) as exc_info2:
        asyncio.run(exporter.export_document(ws_dir, "slides.md", "html", False, []))
    assert exc_info2.value.status_code == 504
    assert pandoc_kwargs[0].get("start_new_session") is True
    assert callable(pandoc_kwargs[0].get("preexec_fn"))
    assert fake_pandoc.killed is True
