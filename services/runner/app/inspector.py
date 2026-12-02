# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

from typing import Any
from fastapi import HTTPException
from .sessions import KernelSession


def get_environment_snapshot(session: KernelSession | None) -> list[dict[str, Any]]:
    if session is None:
        return []
    return list(session.last_env)


async def inspect_dataframe_page(
    session: KernelSession | None,
    var_name: str,
    row_offset: int = 0,
    row_limit: int = 100,
    col_offset: int = 0,
    col_limit: int = 50,
    sort_by: str | None = None,
    sort_dir: str = "asc",
    search: str | None = None,
) -> dict[str, Any]:
    if session is None:
        raise HTTPException(
            status_code=404, detail="No active kernel session for this workspace"
        )
    res = await session.inspect_python_dataframe(
        var_name=var_name,
        row_offset=row_offset,
        row_limit=row_limit,
        col_offset=col_offset,
        col_limit=col_limit,
        sort_by=sort_by,
        sort_dir=sort_dir,
        search=search,
    )
    if not res.get("ok"):
        err = str(res.get("error") or "Unable to inspect DataFrame variable")
        status = 404 if "not found" in err.lower() else 400
        raise HTTPException(status_code=status, detail=err)
    return dict(res["page"])
