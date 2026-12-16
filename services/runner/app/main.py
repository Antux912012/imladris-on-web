# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Literal
from fastapi import Depends, FastAPI
from pydantic import BaseModel, Field

from .exporter import export_document
from .inspector import get_environment_snapshot, inspect_dataframe_page
from .security import get_runner_secret, resolve_workspace_cwd, verify_runner_secret
from .sessions import SessionManager

sessions = SessionManager()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    get_runner_secret()  # Fail fast in vps mode if secret is invalid

    async def _prune_loop() -> None:
        while True:
            await asyncio.sleep(120)
            try:
                await sessions.prune_idle()
            except Exception:
                pass

    prune_task = asyncio.create_task(_prune_loop())
    try:
        yield
    finally:
        prune_task.cancel()
        try:
            await prune_task
        except asyncio.CancelledError:
            pass
        await sessions.close_all()


app = FastAPI(title="Imladris Runner", version="0.2.0", lifespan=lifespan)


class ExecutePayload(BaseModel):
    workspaceId: str
    sessionKey: str
    engine: Literal["python", "r", "bash", "julia", "sql"] = "python"
    code: str
    timeoutMs: int = Field(default=60000, ge=100, le=300000)
    toolchainId: str | None = None
    toolchainImage: str | None = None


class RestartPayload(BaseModel):
    sessionKey: str


class ExportPayload(BaseModel):
    workspaceId: str
    sessionKey: str
    sourcePath: str
    format: Literal[
        "html",
        "pdf",
        "docx",
        "rtf",
        "odt",
        "odp",
        "latex",
        "revealjs",
        "ipynb",
        "mallorn",
    ] = "html"
    includeProvenance: bool = True


class InspectDataFramePayload(BaseModel):
    sessionKey: str
    varName: str
    rowOffset: int = Field(default=0, ge=0)
    rowLimit: int = Field(default=100, ge=1, le=1000)
    colOffset: int = Field(default=0, ge=0)
    colLimit: int = Field(default=50, ge=1, le=200)
    sortBy: str | None = None
    sortDir: Literal["asc", "desc"] = "asc"
    search: str | None = None


@app.get("/health")
async def health() -> dict[str, object]:
    return {"ok": True, "service": "imladris-runner"}


@app.post("/execute", dependencies=[Depends(verify_runner_secret)])
async def execute_code(payload: ExecutePayload) -> dict[str, object]:
    await sessions.prune_idle()
    ws_dir = resolve_workspace_cwd(payload.workspaceId)
    session_key = (
        f"{payload.sessionKey}:{payload.toolchainId}"
        if payload.toolchainId
        else payload.sessionKey
    )
    session = sessions.get_or_create(session_key, ws_dir)
    if payload.engine == "python":
        res = await session.execute_python(payload.code, payload.timeoutMs)
    elif payload.engine == "sql":
        res = await session.execute_sql(payload.code, payload.timeoutMs)
    else:
        res = await session.execute_shell(payload.engine, payload.code, payload.timeoutMs)
    if payload.toolchainId:
        res["toolchainId"] = payload.toolchainId
    return res


@app.post("/restart", dependencies=[Depends(verify_runner_secret)])
async def restart_kernel(payload: RestartPayload) -> dict[str, object]:
    await sessions.restart(payload.sessionKey)
    return {"ok": True}


@app.get("/environment", dependencies=[Depends(verify_runner_secret)])
async def get_environment(sessionKey: str) -> dict[str, object]:
    session = sessions.get(sessionKey)
    return {"variables": get_environment_snapshot(session)}


@app.post("/inspect-dataframe", dependencies=[Depends(verify_runner_secret)])
async def inspect_dataframe(payload: InspectDataFramePayload) -> dict[str, object]:
    session = sessions.get(payload.sessionKey)
    return await inspect_dataframe_page(
        session=session,
        var_name=payload.varName,
        row_offset=payload.rowOffset,
        row_limit=payload.rowLimit,
        col_offset=payload.colOffset,
        col_limit=payload.colLimit,
        sort_by=payload.sortBy,
        sort_dir=payload.sortDir,
        search=payload.search,
    )


@app.post("/export", dependencies=[Depends(verify_runner_secret)])
async def export_doc(payload: ExportPayload) -> dict[str, object]:
    ws_dir = resolve_workspace_cwd(payload.workspaceId)
    session = sessions.get(payload.sessionKey)
    env_vars = get_environment_snapshot(session)
    return await export_document(
        workspace_dir=ws_dir,
        source_rel_path=payload.sourcePath,
        export_format=payload.format,
        include_provenance=payload.includeProvenance,
        env_vars=env_vars,
    )
