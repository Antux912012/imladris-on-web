# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0

from __future__ import annotations

import ast
import base64
import io
import json
import math
import os
import sys
import traceback
from contextlib import redirect_stderr, redirect_stdout
from typing import Any

_MAX_OUTPUT_CHARS = 1_000_000


def _inspect_ns(ns: dict[str, object]) -> list[dict[str, object]]:
    items: list[dict[str, object]] = []
    for name, val in list(ns.items()):
        if name.startswith("_") or callable(val) or type(val).__name__ == "module":
            continue
        type_name = type(val).__name__
        rows: int | None = None
        cols: int | None = None
        columns: list[str] = []
        is_df = False
        if hasattr(val, "obs") and hasattr(getattr(val, "obs"), "columns"):
            obs = getattr(val, "obs")
            try:
                columns = [str(c) for c in list(obs.columns)[:100]]
                rows = int(obs.shape[0])
                cols = int(obs.shape[1])
                is_df = True
            except Exception:
                pass
        else:
            if hasattr(val, "shape"):
                try:
                    shp = getattr(val, "shape")
                    if isinstance(shp, tuple) and len(shp) >= 1:
                        rows = int(shp[0])
                    if isinstance(shp, tuple) and len(shp) >= 2:
                        cols = int(shp[1])
                        if getattr(val, "ndim", 0) == 2:
                            is_df = True
                            columns = [f"col_{i}" for i in range(min(cols, 100))]
                except Exception:
                    pass
            if hasattr(val, "columns"):
                try:
                    columns = [str(c) for c in list(getattr(val, "columns"))[:100]]
                    is_df = True
                except Exception:
                    columns = []
        try:
            preview = repr(val)
        except Exception:
            preview = f"<{type_name}>"
        if len(preview) > 120:
            preview = preview[:117] + "..."
        items.append(
            {
                "name": name,
                "type": type_name,
                "preview": preview,
                "isDataFrame": is_df,
                "columns": columns,
                "rows": rows,
                "cols": cols,
            }
        )
    return items[:100]


def _extract_tabular(
    val: Any,
    row_offset: int = 0,
    row_limit: int | None = None,
    col_offset: int = 0,
    col_limit: int | None = None,
) -> tuple[list[str], list[list[str]], int, int] | None:
    # AnnData -> inspect .obs DataFrame
    if hasattr(val, "obs") and hasattr(getattr(val, "obs"), "columns"):
        val = getattr(val, "obs")

    # Polars DataFrame
    if type(val).__module__.startswith("polars") and hasattr(val, "columns") and hasattr(val, "rows"):
        all_cols = [str(c) for c in val.columns]
        total_rows = int(val.height) if hasattr(val, "height") else len(val)
        total_cols = len(all_cols)
        c_slice = all_cols[col_offset : col_offset + col_limit] if col_limit is not None else all_cols
        sub = val.select(c_slice) if col_limit is not None else val
        if row_limit is not None:
            sub = sub.slice(row_offset, row_limit)
        raw_rows = sub.rows()
        rows = [["" if cell is None else str(cell) for cell in r] for r in raw_rows]
        return c_slice, rows, total_rows, total_cols

    # Pandas DataFrame
    if hasattr(val, "columns") and hasattr(val, "iloc") and hasattr(val, "to_numpy"):
        all_cols = [str(c) for c in list(val.columns)]
        total_rows = int(val.shape[0])
        total_cols = len(all_cols)
        r_end = None if row_limit is None else row_offset + row_limit
        c_end = None if col_limit is None else col_offset + col_limit
        sub = val.iloc[row_offset:r_end, col_offset:c_end] if (row_limit is not None or col_limit is not None) else val
        cols = [str(c) for c in list(sub.columns)]
        rows: list[list[str]] = []
        for r in sub.itertuples(index=False, name=None):
            row_strs: list[str] = []
            for cell in r:
                if cell is None:
                    row_strs.append("")
                elif isinstance(cell, float) and math.isnan(cell):
                    row_strs.append("NaN")
                else:
                    row_strs.append(str(cell))
            rows.append(row_strs)
        return cols, rows, total_rows, total_cols

    # NumPy 2D ndarray
    if getattr(val, "ndim", 0) == 2 and hasattr(val, "tolist") and hasattr(val, "shape"):
        shp = val.shape
        total_rows = int(shp[0])
        total_cols = int(shp[1])
        r_end = total_rows if row_limit is None else row_offset + row_limit
        c_end = total_cols if col_limit is None else col_offset + col_limit
        cols = [f"col_{i}" for i in range(col_offset, min(c_end, total_cols))]
        data = val[row_offset:r_end, col_offset:c_end].tolist()
        rows = [[str(cell) for cell in r] for r in data]
        return cols, rows, total_rows, total_cols

    # List of dicts
    if isinstance(val, list) and len(val) > 0 and isinstance(val[0], dict):
        all_cols = list(dict.fromkeys(str(k) for item in val if isinstance(item, dict) for k in item.keys()))
        total_rows = len(val)
        total_cols = len(all_cols)
        c_slice = all_cols[col_offset : col_offset + col_limit] if col_limit is not None else all_cols
        r_end = total_rows if row_limit is None else row_offset + row_limit
        rows = [
            ["" if item.get(c) is None else str(item.get(c)) for c in c_slice]
            for item in val[row_offset:r_end]
            if isinstance(item, dict)
        ]
        return c_slice, rows, total_rows, total_cols

    return None


def _try_parse_num(s: str) -> float | None:
    t = s.strip()
    if not t:
        return None
    low = t.lower()
    if low in ("na", "n/a", "null", "none", "."):
        return None
    if low == "nan":
        return float("nan")
    try:
        return float(t)
    except ValueError:
        return None


def _compute_col_stats(cols: list[str], rows: list[list[str]]) -> list[dict[str, object]]:
    stats: list[dict[str, object]] = []
    for ci, name in enumerate(cols):
        non_null = 0
        null_count = 0
        num_count = 0
        bool_count = 0
        finite_vals: list[float] = []
        uniq: set[str] = set()
        for r in rows:
            v = r[ci].strip() if ci < len(r) else ""
            if v.lower() in ("", "na", "n/a", "nan", "null", "none", "."):
                null_count += 1
                continue
            non_null += 1
            if len(uniq) < 10000:
                uniq.add(v)
            if v.lower() in ("true", "false"):
                bool_count += 1
            n = _try_parse_num(v)
            if n is not None:
                num_count += 1
                if math.isfinite(n):
                    finite_vals.append(n)
        dtype = "string"
        if non_null > 0 and num_count == non_null:
            dtype = "numeric"
        elif non_null > 0 and bool_count == non_null:
            dtype = "boolean"
        item: dict[str, object] = {
            "name": name,
            "dtype": dtype,
            "nonNullCount": non_null,
            "nullCount": null_count,
            "uniqueCount": len(uniq),
        }
        if dtype == "numeric" and finite_vals:
            item["min"] = min(finite_vals)
            item["max"] = max(finite_vals)
            item["mean"] = round(sum(finite_vals) / len(finite_vals), 6)
        stats.append(item)
    return stats


def _handle_inspect(ns: dict[str, object], req: dict[str, Any]) -> dict[str, object]:
    var_name = str(req.get("varName", "")).strip()
    if not var_name or var_name not in ns:
        return {"ok": False, "error": f"Variable '{var_name}' not found in Python session"}

    search = str(req.get("search") or "").strip().lower()
    sort_by = req.get("sortBy")
    row_offset = max(0, int(req.get("rowOffset", 0)))
    row_limit = max(1, min(1000, int(req.get("rowLimit", 100))))
    col_offset = max(0, int(req.get("colOffset", 0)))
    col_limit = max(1, min(200, int(req.get("colLimit", 50))))

    if not search and not (isinstance(sort_by, str) and sort_by):
        fast = _extract_tabular(
            ns[var_name],
            row_offset=row_offset,
            row_limit=row_limit,
            col_offset=col_offset,
            col_limit=col_limit,
        )
        if fast is None:
            return {
                "ok": False,
                "error": f"Variable '{var_name}' ({type(ns[var_name]).__name__}) is not a supported tabular object",
            }
        page_cols, page_rows, total_rows, total_cols = fast
        return {
            "ok": True,
            "page": {
                "format": "dataframe",
                "columns": page_cols,
                "totalColumns": total_cols,
                "colOffset": col_offset,
                "colLimit": col_limit,
                "rows": page_rows,
                "totalRows": total_rows,
                "filteredRows": total_rows,
                "rowOffset": row_offset,
                "rowLimit": row_limit,
                "columnStats": _compute_col_stats(page_cols, page_rows),
            },
        }

    extracted = _extract_tabular(ns[var_name])
    if extracted is None:
        return {
            "ok": False,
            "error": f"Variable '{var_name}' ({type(ns[var_name]).__name__}) is not a supported tabular object",
        }

    all_cols, all_rows, total_rows, total_cols = extracted

    filtered = (
        [r for r in all_rows if any(search in cell.lower() for cell in r)]
        if search
        else list(all_rows)
    )

    sort_dir = str(req.get("sortDir") or "asc").lower()
    if isinstance(sort_by, str) and sort_by in all_cols:
        sidx = all_cols.index(sort_by)
        reverse = sort_dir == "desc"
        non_empty = [r[sidx] for r in filtered if r[sidx].strip().lower() not in ("", "na", "nan", "null", "none")]
        is_num = len(non_empty) > 0 and all(_try_parse_num(x) is not None for x in non_empty)

        def _sort_key(row: list[str]) -> tuple[int, Any]:
            raw = row[sidx].strip() if sidx < len(row) else ""
            if raw.lower() in ("", "na", "n/a", "nan", "null", "none", "."):
                return (1, 0)
            if is_num:
                val = _try_parse_num(raw)
                if val is None or math.isnan(val):
                    return (1, 0)
                return (0, -val if reverse else val)
            return (0, raw)

        if is_num:
            filtered.sort(key=_sort_key)
        else:
            missing = [r for r in filtered if r[sidx].strip().lower() in ("", "na", "n/a", "nan", "null", "none", ".")]
            present = [r for r in filtered if r[sidx].strip().lower() not in ("", "na", "n/a", "nan", "null", "none", ".")]
            present.sort(key=lambda r: r[sidx], reverse=reverse)
            filtered = present + missing

    row_offset = max(0, int(req.get("rowOffset", 0)))
    row_limit = max(1, min(1000, int(req.get("rowLimit", 100))))
    col_offset = max(0, int(req.get("colOffset", 0)))
    col_limit = max(1, min(200, int(req.get("colLimit", 50))))

    page_cols = all_cols[col_offset : col_offset + col_limit]
    page_rows = [
        r[col_offset : col_offset + col_limit]
        for r in filtered[row_offset : row_offset + row_limit]
    ]
    sliced_for_stats = [r[col_offset : col_offset + col_limit] for r in filtered]

    return {
        "ok": True,
        "page": {
            "format": "dataframe",
            "columns": page_cols,
            "totalColumns": total_cols,
            "colOffset": col_offset,
            "colLimit": col_limit,
            "rows": page_rows,
            "totalRows": total_rows,
            "filteredRows": len(filtered),
            "rowOffset": row_offset,
            "rowLimit": row_limit,
            "columnStats": _compute_col_stats(page_cols, sliced_for_stats),
        },
    }


def _capture_plots() -> list[str]:
    plots: list[str] = []
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return plots
    try:
        fig_nums = plt.get_fignums()[:12]
        for num in fig_nums:
            fig = plt.figure(num)
            buf = io.BytesIO()
            fig.savefig(buf, format="png", bbox_inches="tight", dpi=130)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            plots.append(f"data:image/png;base64,{b64}")
        plt.close("all")
    except Exception:
        pass
    return plots


class _BoundedStringIO(io.StringIO):
    def __init__(self, limit: int = _MAX_OUTPUT_CHARS) -> None:
        super().__init__()
        self._limit = limit
        self._len = 0
        self._truncated = False

    def write(self, s: str) -> int:
        if self._truncated:
            return len(s)
        rem = self._limit - self._len
        if len(s) <= rem:
            self._len += len(s)
            return super().write(s)
        if rem > 0:
            super().write(s[:rem])
            self._len += rem
        super().write("\n...[output truncated]")
        self._truncated = True
        return len(s)


def _truncate(text: str) -> str:
    if len(text) <= _MAX_OUTPUT_CHARS or text.endswith("\n...[output truncated]"):
        return text
    return text[:_MAX_OUTPUT_CHARS] + "\n...[output truncated]"


def main() -> None:
    ipc_fd = os.dup(1)
    devnull_fd = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull_fd, 1)
    os.close(devnull_fd)
    ipc_out = os.fdopen(ipc_fd, "w", encoding="utf-8", buffering=1)

    ns: dict[str, object] = {"__name__": "__main__"}
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req = json.loads(line)
        op = str(req.get("op", "exec"))

        if op == "inspect":
            resp = _handle_inspect(ns, req)
            ipc_out.write(json.dumps(resp) + "\n")
            ipc_out.flush()
            continue

        code = str(req.get("code", ""))
        out_buf = _BoundedStringIO()
        err_buf = _BoundedStringIO()
        ok = True
        try:
            tree = ast.parse(code, "<imladris-cell>", "exec")
            with redirect_stdout(out_buf), redirect_stderr(err_buf):
                if tree.body and isinstance(tree.body[-1], ast.Expr):
                    last_expr = ast.Expression(body=tree.body[-1].value)
                    if len(tree.body) > 1:
                        prefix = ast.Module(body=tree.body[:-1], type_ignores=[])
                        exec(compile(prefix, "<imladris-cell>", "exec"), ns, ns)
                    val = eval(compile(last_expr, "<imladris-cell>", "eval"), ns, ns)
                    if val is not None:
                        print(repr(val))
                else:
                    exec(compile(tree, "<imladris-cell>", "exec"), ns, ns)
        except Exception:
            ok = False
            traceback.print_exc(file=err_buf)

        plots = _capture_plots()
        resp = {
            "ok": ok,
            "stdout": _truncate(out_buf.getvalue()),
            "stderr": _truncate(err_buf.getvalue()),
            "plots": plots,
            "env": _inspect_ns(ns),
        }
        ipc_out.write(json.dumps(resp) + "\n")
        ipc_out.flush()


if __name__ == "__main__":
    main()
