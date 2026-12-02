// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Table2,
  X,
} from "lucide-react";
import type { DataGridPage } from "@imladris/shared";
import { api } from "../lib/api";
import { useWorkspaceStore } from "../state/workspaceStore";

const ROW_PAGE_SIZE = 100;
const COL_PAGE_SIZE = 50;

export function DataGridModal() {
  const { activeWorkspace, dataGridTarget, setDataGridTarget } = useWorkspaceStore();

  const [page, setPage] = useState(0);
  const [colPage, setColPage] = useState(0);
  const [sortCol, setSortCol] = useState<string>("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [filter, setFilter] = useState("");
  const [appliedFilter, setAppliedFilter] = useState("");
  const [gridData, setGridData] = useState<DataGridPage | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset pagination when target changes
  useEffect(() => {
    setPage(0);
    setColPage(0);
    setSortCol("");
    setSortDir("asc");
    setFilter("");
    setAppliedFilter("");
    setGridData(null);
    setError(null);
  }, [dataGridTarget]);

  const loadData = useCallback(async () => {
    if (!activeWorkspace || !dataGridTarget) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDataGrid(activeWorkspace.id, {
        ...(dataGridTarget.kind === "file"
          ? { path: dataGridTarget.path }
          : { varName: dataGridTarget.varName }),
        page,
        colPage,
        rowLimit: ROW_PAGE_SIZE,
        colLimit: COL_PAGE_SIZE,
        sortCol: sortCol || undefined,
        sortDir,
        filter: appliedFilter || undefined,
      });
      setGridData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load DataGrid");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, dataGridTarget, page, colPage, sortCol, sortDir, appliedFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!dataGridTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDataGridTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dataGridTarget, setDataGridTarget]);

  if (!dataGridTarget) return null;

  const title =
    dataGridTarget.kind === "file" ? dataGridTarget.path : `DataFrame: ${dataGridTarget.varName}`;

  const totalPages = gridData
    ? Math.max(1, Math.ceil(gridData.filteredRows / Math.max(1, gridData.rowLimit)))
    : 1;
  const totalColPages = gridData
    ? Math.max(1, Math.ceil(gridData.totalColumns / Math.max(1, gridData.colLimit)))
    : 1;

  function toggleSort(col: string) {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
    setPage(0);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setDataGridTarget(null)}
    >
      <div
        className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
          style={{
            backgroundColor: "var(--bg-header)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <Table2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span className="font-mono text-xs font-semibold">{title}</span>
            {gridData && (
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--fg-muted)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                {gridData.format.toUpperCase()} · {gridData.filteredRows.toLocaleString()} /{" "}
                {gridData.totalRows.toLocaleString()} rows × {gridData.totalColumns} cols
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(0);
                setAppliedFilter(filter.trim());
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1"
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <Search className="h-3.5 w-3.5" style={{ color: "var(--fg-muted)" }} />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter rows..."
                className="w-40 bg-transparent text-xs outline-none"
              />
            </form>

            <button
              type="button"
              onClick={() => setShowStats((v) => !v)}
              className="ui-control flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium"
              style={{
                borderColor: showStats ? "var(--accent)" : undefined,
                color: showStats ? "var(--accent)" : undefined,
              }}
            >
              <BarChart3 className="h-3.5 w-3.5" /> Column Stats
            </button>

            <button
              type="button"
              onClick={() => void loadData()}
              className="ui-control rounded-md p-1.5"
              title="Refresh"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setDataGridTarget(null)}
              aria-label="Close"
              className="ui-hover rounded p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Optional Column Summary Statistics Drawer */}
        {showStats && gridData && (
          <div
            className="max-h-44 overflow-auto p-3"
            style={{
              backgroundColor: "var(--bg-window)",
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            <div className="mb-1.5 text-[11px] font-semibold uppercase" style={{ color: "var(--fg-muted)" }}>
              Column Summary Statistics (Visible Window)
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {gridData.columnStats.map((st) => (
                <div
                  key={st.name}
                  className="rounded-lg p-2 text-[11px]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between font-mono font-semibold">
                    <span className="truncate">{st.name}</span>
                    <span className="text-[10px] uppercase" style={{ color: "var(--accent)" }}>
                      {st.dtype}
                    </span>
                  </div>
                  <div className="mt-1 space-y-0.5 text-[10px]" style={{ color: "var(--fg-muted)" }}>
                    <div>
                      Non-null: {st.nonNullCount} · Missing: {st.nullCount} · Unique: {st.uniqueCount}
                    </div>
                    {st.dtype === "numeric" && st.min !== undefined && st.max !== undefined && (
                      <div className="font-mono">
                        Min {st.min} · Mean {st.mean !== undefined ? st.mean.toFixed(2) : "—"} · Max {st.max}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="px-4 py-2 text-xs" style={{ color: "var(--danger)" }}>
            {error}
          </div>
        )}

        {/* Table Body */}
        <div className="min-h-0 flex-1 overflow-auto">
          {!gridData ? (
            <div className="p-8 text-center text-xs" style={{ color: "var(--fg-muted)" }}>
              {loading ? "Loading tabular slice..." : "No data available."}
            </div>
          ) : (
            <table className="w-full border-collapse text-left font-mono text-[11px]">
              <thead className="sticky top-0 z-10" style={{ backgroundColor: "var(--bg-sidebar)" }}>
                <tr>
                  <th
                    className="w-12 px-2 py-1.5 text-right text-[10px]"
                    style={{
                      color: "var(--fg-muted)",
                      borderBottom: "1px solid var(--border-subtle)",
                      borderRight: "1px solid var(--border-subtle)",
                    }}
                  >
                    #
                  </th>
                  {gridData.columns.map((col) => {
                    const isSorted = sortCol === col;
                    return (
                      <th
                        key={col}
                        onClick={() => toggleSort(col)}
                        className="cursor-pointer select-none whitespace-nowrap px-2.5 py-1.5 font-semibold hover:underline"
                        style={{
                          borderBottom: "1px solid var(--border-subtle)",
                          borderRight: "1px solid var(--border-subtle)",
                        }}
                      >
                        <span className="inline-flex items-center gap-1">
                          {col}
                          {isSorted &&
                            (sortDir === "asc" ? (
                              <ArrowUp className="h-3 w-3" style={{ color: "var(--accent)" }} />
                            ) : (
                              <ArrowDown className="h-3 w-3" style={{ color: "var(--accent)" }} />
                            ))}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {gridData.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={gridData.columns.length + 1}
                      className="py-8 text-center font-sans text-xs"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      No rows match the current filter.
                    </td>
                  </tr>
                ) : (
                  gridData.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="ui-hover"
                      style={{ borderBottom: "1px solid var(--border-subtle)" }}
                    >
                      <td
                        className="px-2 py-1 text-right text-[10px]"
                        style={{
                          color: "var(--fg-muted)",
                          borderRight: "1px solid var(--border-subtle)",
                        }}
                      >
                        {gridData.rowOffset + rIdx + 1}
                      </td>
                      {gridData.columns.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          className="max-w-[260px] truncate px-2.5 py-1"
                          title={row[cIdx] ?? ""}
                          style={{ borderRight: "1px solid var(--border-subtle)" }}
                        >
                          {row[cIdx] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer (Rows + 50-Col Window) */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs"
          style={{
            backgroundColor: "var(--bg-header)",
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <span style={{ color: "var(--fg-muted)" }}>Rows:</span>
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="ui-control flex items-center gap-0.5 rounded px-2 py-0.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="font-mono">
              Page {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="ui-control flex items-center gap-0.5 rounded px-2 py-0.5 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span style={{ color: "var(--fg-muted)" }}>Columns (50/page):</span>
            <button
              type="button"
              disabled={colPage <= 0}
              onClick={() => setColPage((c) => Math.max(0, c - 1))}
              className="ui-control flex items-center gap-0.5 rounded px-2 py-0.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Cols
            </button>
            <span className="font-mono">
              Window {colPage + 1} / {totalColPages}
            </span>
            <button
              type="button"
              disabled={colPage + 1 >= totalColPages}
              onClick={() => setColPage((c) => c + 1)}
              className="ui-control flex items-center gap-0.5 rounded px-2 py-0.5 disabled:opacity-40"
            >
              Cols <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
