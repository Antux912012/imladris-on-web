// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useMemo } from "react";
import { BookOpen, Code2, Hash, Link2, Plus } from "lucide-react";
import {
  analyzeManuscriptStats,
  extractCrossRefLabels,
  extractDocumentOutline,
} from "@imladris/shared";
import { useWorkspaceStore } from "../state/workspaceStore";

export function OutlinePane() {
  const {
    docContent,
    activeFilePath,
    jumpToEditorLine,
    insertIntoEditor,
  } = useWorkspaceStore();

  const outline = useMemo(
    () => extractDocumentOutline(docContent, activeFilePath ?? undefined),
    [docContent, activeFilePath]
  );

  const crossRefs = useMemo(() => extractCrossRefLabels(docContent), [docContent]);
  const stats = useMemo(() => analyzeManuscriptStats(docContent), [docContent]);

  return (
    <div
      className="flex h-full flex-col overflow-hidden text-xs"
      style={{ backgroundColor: "var(--bg-surface)" }}
    >
      {/* Live Manuscript Statistics Bar */}
      <div
        className="grid grid-cols-4 gap-1 p-2 text-center"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div className="rounded px-1 py-1" style={{ backgroundColor: "var(--bg-surface)" }}>
          <div className="font-mono text-xs font-bold">{stats.words}</div>
          <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
            Words
          </div>
        </div>
        <div className="rounded px-1 py-1" style={{ backgroundColor: "var(--bg-surface)" }}>
          <div className="font-mono text-xs font-bold">{stats.characters}</div>
          <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
            Chars
          </div>
        </div>
        <div className="rounded px-1 py-1" style={{ backgroundColor: "var(--bg-surface)" }}>
          <div className="font-mono text-xs font-bold">{stats.codeChunks}</div>
          <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
            Chunks
          </div>
        </div>
        <div className="rounded px-1 py-1" style={{ backgroundColor: "var(--bg-surface)" }}>
          <div className="font-mono text-xs font-bold">
            {Math.max(1, Math.round(stats.readingTimeMinutes))}m
          </div>
          <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
            Read
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-2">
        {/* Headings & Chunks Outline */}
        <div>
          <div
            className="mb-1 flex items-center justify-between px-1 text-[10px] font-semibold uppercase"
            style={{ color: "var(--fg-muted)" }}
          >
            <span>Document Outline ({outline.length})</span>
            <span>
              {stats.equations} eq · {stats.citations} cites
            </span>
          </div>
          {outline.length === 0 ? (
            <div className="flex items-center gap-1.5 px-1 py-2" style={{ color: "var(--fg-muted)" }}>
              <BookOpen className="h-3.5 w-3.5" /> No headings or code chunks yet.
            </div>
          ) : (
            <div className="space-y-0.5">
              {outline.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpToEditorLine(item.line)}
                  className="ui-hover flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left"
                  style={{
                    paddingLeft: `${6 + Math.max(0, item.level - 1) * 10}px`,
                  }}
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    {item.kind === "chunk" ? (
                      <Code2 className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} />
                    ) : (
                      <Hash className="h-3 w-3 shrink-0" style={{ color: "var(--fg-muted)" }} />
                    )}
                    <span className="truncate">{item.title}</span>
                  </span>
                  <span
                    className="shrink-0 font-mono text-[10px]"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    L{item.line}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cross-Reference Labels */}
        <div className="pt-2" style={{ borderTop: "1px solid var(--border-subtle)" }}>
          <div
            className="mb-1 px-1 text-[10px] font-semibold uppercase"
            style={{ color: "var(--fg-muted)" }}
          >
            Cross-References ({crossRefs.length})
          </div>
          {crossRefs.length === 0 ? (
            <div className="px-1 text-[11px]" style={{ color: "var(--fg-muted)" }}>
              Add <code>#fig-*</code>, <code>#tbl-*</code>, <code>#sec-*</code>, or{" "}
              <code>#eq-*</code> labels to cross-reference.
            </div>
          ) : (
            <div className="space-y-1">
              {crossRefs.map((ref) => (
                <div
                  key={`${ref.label}-${ref.line}`}
                  className="flex items-center justify-between gap-1 rounded px-1.5 py-1"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => jumpToEditorLine(ref.line)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left"
                    title={ref.caption ?? `Jump to line ${ref.line}`}
                  >
                    <Link2 className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} />
                    <span className="truncate font-mono text-[11px]">@{ref.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertIntoEditor(`@${ref.label}`)}
                    title={`Insert @${ref.label}`}
                    className="ui-hover flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium"
                  >
                    <Plus className="h-2.5 w-2.5" /> Cite
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
