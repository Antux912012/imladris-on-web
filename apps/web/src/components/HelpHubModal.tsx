// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useState } from "react";
import { BookOpen, ExternalLink, HelpCircle, Plus, Search, X } from "lucide-react";
import {
  HELP_DOMAINS,
  lookupHelpSymbol,
  searchHelpEntries,
} from "@imladris/shared";
import { useWorkspaceStore } from "../state/workspaceStore";

export function HelpHubModal() {
  const {
    showHelpHubModal,
    setShowHelpHubModal,
    helpSearchQuery,
    insertIntoEditor,
    appendConsole,
  } = useWorkspaceStore();

  const [query, setQuery] = useState("");
  const [selectedDomainId, setSelectedDomainId] = useState<string>("all");

  useEffect(() => {
    if (!showHelpHubModal) return;
    if (helpSearchQuery.trim()) {
      setQuery(helpSearchQuery.trim());
      const hit = lookupHelpSymbol(helpSearchQuery.trim());
      if (hit) setSelectedDomainId(hit.domain.id);
      else setSelectedDomainId("all");
    } else {
      setQuery("");
      setSelectedDomainId(HELP_DOMAINS[0]?.id ?? "all");
    }
  }, [showHelpHubModal, helpSearchQuery]);

  useEffect(() => {
    if (!showHelpHubModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowHelpHubModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showHelpHubModal, setShowHelpHubModal]);

  const entries = useMemo(() => {
    return searchHelpEntries(
      query,
      selectedDomainId === "all" ? undefined : selectedDomainId
    );
  }, [query, selectedDomainId]);

  const activeDomain = useMemo(
    () => HELP_DOMAINS.find((d) => d.id === selectedDomainId) ?? null,
    [selectedDomainId]
  );

  if (!showHelpHubModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowHelpHubModal(false)}
    >
      <div
        className="flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-3 px-4 py-3"
          style={{
            backgroundColor: "var(--bg-header)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex shrink-0 items-center gap-2 font-semibold">
            <HelpCircle className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Help &amp; Documentation Hub ({HELP_DOMAINS.length} Domains · F1)</span>
          </div>
          <div className="flex flex-1 items-center gap-2 max-w-md">
            <div
              className="flex flex-1 items-center gap-1.5 rounded-md px-2.5 py-1"
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <Search className="h-3.5 w-3.5" style={{ color: "var(--fg-muted)" }} />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (e.target.value.trim()) setSelectedDomainId("all");
                }}
                placeholder="Search R, CRAN, Python, Quarto, LaTeX, Galaxy, Cytoscape..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowHelpHubModal(false)}
            aria-label="Close"
            className="ui-hover rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Domain Sidebar */}
          <aside
            className="w-60 shrink-0 overflow-y-auto p-2 space-y-1"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderRight: "1px solid var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedDomainId("all")}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium"
              style={{
                backgroundColor:
                  selectedDomainId === "all" ? "var(--accent)" : "transparent",
                color:
                  selectedDomainId === "all" ? "var(--accent-fg)" : "var(--fg-primary)",
              }}
            >
              <span>All Domains ({HELP_DOMAINS.length})</span>
            </button>
            {HELP_DOMAINS.map((dom) => {
              const active = dom.id === selectedDomainId;
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => setSelectedDomainId(dom.id)}
                  className="flex w-full flex-col rounded-md px-2.5 py-1.5 text-left text-xs"
                  style={{
                    backgroundColor: active ? "var(--accent)" : "transparent",
                    color: active ? "var(--accent-fg)" : "var(--fg-primary)",
                  }}
                >
                  <span className="truncate font-medium">{dom.title}</span>
                  <span
                    className="truncate text-[10px]"
                    style={{
                      color: active ? "var(--accent-fg)" : "var(--fg-muted)",
                      opacity: active ? 0.85 : 1,
                    }}
                  >
                    {dom.track} · {dom.entries.length} guides
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Entries List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-3">
            {activeDomain && (
              <div
                className="flex items-center justify-between rounded-lg px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <div className="font-semibold">{activeDomain.title}</div>
                  <div className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                    {activeDomain.track} · Offline-First Built-in Manual
                  </div>
                </div>
                <a
                  href={activeDomain.canonicalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                >
                  <ExternalLink className="h-3 w-3" /> Official Docs
                </a>
              </div>
            )}

            {entries.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-xs" style={{ color: "var(--fg-muted)" }}>
                <BookOpen className="mb-2 h-6 w-6 opacity-50" />
                No documentation entries matched “{query}”.
              </div>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.id}
                  className="space-y-2 rounded-xl p-3.5 text-xs"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <code
                          className="rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--accent)",
                            border: "1px solid var(--border-subtle)",
                          }}
                        >
                          {entry.symbol}
                        </code>
                        <span className="font-semibold">{entry.title}</span>
                      </div>
                      <p className="mt-1 text-[11px]" style={{ color: "var(--fg-muted)" }}>
                        {entry.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        insertIntoEditor(`\n${entry.snippet}\n`);
                        appendConsole("info", `Inserted snippet: ${entry.symbol}`);
                        setShowHelpHubModal(false);
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold"
                      style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                    >
                      <Plus className="h-3 w-3" /> Insert Snippet
                    </button>
                  </div>
                  <pre
                    className="overflow-x-auto rounded-lg p-2.5 font-mono text-[11px]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    {entry.snippet}
                  </pre>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
