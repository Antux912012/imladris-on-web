# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

import functools
import hashlib
import platform
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def compute_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


@functools.lru_cache(maxsize=16)
def _detect_tool_version(cmd: tuple[str, ...]) -> str | None:
    if shutil.which(cmd[0]) is None:
        return None
    try:
        out = subprocess.check_output(list(cmd), stderr=subprocess.STDOUT, timeout=3)
        return out.decode("utf-8", errors="replace").splitlines()[0].strip()
    except Exception:
        return None


def build_provenance_record(
    source_path: Path,
    source_rel_path: str,
    env_vars: list[dict[str, Any]],
) -> dict[str, Any]:
    return {
        "schema": "imladris-provenance/v2",
        "sourceRelPath": source_rel_path,
        "sourceSha256": compute_sha256(source_path),
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
        "pythonVersion": sys.version.split()[0],
        "rVersion": _detect_tool_version(("Rscript", "--version")),
        "pandocVersion": _detect_tool_version(("pandoc", "--version")),
        "platform": platform.platform(),
        "variableCount": len(env_vars),
    }
