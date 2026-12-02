// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useState } from "react";
import {
  FileCode2,
  FilePlus2,
  FileText,
  FolderGit2,
  Presentation,
  X,
} from "lucide-react";
import {
  CITATION_STYLES,
  PRESENTATION_TEMPLATES,
  PUBLISHER_TEMPLATES,
  createStarterRtf,
  generateLatexDocument,
  generateRprojContent,
} from "@imladris/shared";
import { api } from "../lib/api";
import { useWorkspaceStore } from "../state/workspaceStore";

type TemplatesTab = "latex" | "decks" | "scaffold";

export function TemplatesModal() {
  const {
    showTemplatesModal,
    setShowTemplatesModal,
    activeWorkspace,
    user,
    setFiles,
    selectFile,
    appendConsole,
  } = useWorkspaceStore();

  const [tab, setTab] = useState<TemplatesTab>("latex");
  const [selectedPublisherId, setSelectedPublisherId] = useState<string>(
    PUBLISHER_TEMPLATES[0]?.id ?? "ieee"
  );
  const [selectedCitationId, setSelectedCitationId] = useState<string>(
    PUBLISHER_TEMPLATES[0]?.defaultCitationId ?? "ieee"
  );
  const [manuscriptTitle, setManuscriptTitle] = useState("Reproducible Scientific Study");
  const [manuscriptAuthor, setManuscriptAuthor] = useState(
    user?.displayName ?? "Researcher Name"
  );
  const [filename, setFilename] = useState(
    PUBLISHER_TEMPLATES[0]?.suggestedFilename ?? "ieee_manuscript.tex"
  );

  // Deck state
  const [selectedDeckId, setSelectedDeckId] = useState<string>(
    PRESENTATION_TEMPLATES[0]?.id ?? ""
  );
  const [deckFilename, setDeckFilename] = useState<string>(
    PRESENTATION_TEMPLATES[0]?.suggestedFilename ?? "slides.qmd"
  );

  // Rproj & RTF scaffold state
  const [rprojName, setRprojName] = useState("analysis.Rproj");
  const [rprojSpaces, setRprojSpaces] = useState(2);
  const [rprojRestore, setRprojRestore] = useState<"No" | "Yes" | "Default">("No");
  const [rtfName, setRtfName] = useState("clinical_notes.rtf");
  const [rtfTitle, setRtfTitle] = useState("Clinical Study Notes");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!showTemplatesModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowTemplatesModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showTemplatesModal, setShowTemplatesModal]);

  const activePublisher = useMemo(
    () =>
      PUBLISHER_TEMPLATES.find((t) => t.id === selectedPublisherId) ??
      PUBLISHER_TEMPLATES[0],
    [selectedPublisherId]
  );

  const activeDeck = useMemo(
    () =>
      PRESENTATION_TEMPLATES.find((d) => d.id === selectedDeckId) ??
      PRESENTATION_TEMPLATES[0],
    [selectedDeckId]
  );

  if (!showTemplatesModal) return null;

  async function createFileInWorkspace(relPath: string, content: string) {
    if (!activeWorkspace) return;
    const cleanPath = relPath.trim();
    if (!cleanPath) return;
    setBusy(true);
    setStatus(null);
    try {
      await api.writeFile(activeWorkspace.id, { path: cleanPath, content });
      const listed = await api.listFiles(activeWorkspace.id);
      setFiles(listed.files);
      selectFile(cleanPath);
      appendConsole("info", `Created template file: ${cleanPath}`);
      setShowTemplatesModal(false);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to create file");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowTemplatesModal(false)}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{
            backgroundColor: "var(--bg-header)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <FilePlus2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Academic Templates &amp; Project Scaffolder</span>
          </div>
          <button
            type="button"
            onClick={() => setShowTemplatesModal(false)}
            aria-label="Close"
            className="ui-hover rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div
          className="flex items-center gap-1 px-4 py-2 text-xs"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "latex" as const, label: "Top 10 LaTeX Publishers", icon: FileCode2 },
              { id: "decks" as const, label: "Presentations & Posters", icon: Presentation },
              { id: "scaffold" as const, label: ".Rproj & Rich Text (.rtf)", icon: FolderGit2 },
            ]
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium"
                style={{
                  backgroundColor: tab === t.id ? "var(--bg-surface)" : "transparent",
                  color: tab === t.id ? "var(--accent)" : "var(--fg-muted)",
                  border:
                    tab === t.id
                      ? "1px solid var(--border-subtle)"
                      : "1px solid transparent",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {status && (
          <div className="px-4 py-2 text-xs" style={{ color: "var(--danger)" }}>
            {status}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === "latex" && activePublisher && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-5">
                <div className="text-[11px] font-semibold uppercase" style={{ color: "var(--fg-muted)" }}>
                  Publisher Templates ({PUBLISHER_TEMPLATES.length})
                </div>
                <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                  {PUBLISHER_TEMPLATES.map((tpl) => {
                    const active = tpl.id === selectedPublisherId;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedPublisherId(tpl.id);
                          setSelectedCitationId(tpl.defaultCitationId);
                          setFilename(tpl.suggestedFilename);
                        }}
                        className="w-full rounded-lg p-2.5 text-left text-xs transition-colors"
                        style={{
                          backgroundColor: active ? "var(--bg-window)" : "transparent",
                          border: active
                            ? "1px solid var(--accent)"
                            : "1px solid var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span className="truncate">{tpl.name}</span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px]"
                            style={{
                              backgroundColor: "var(--bg-sidebar)",
                              color: "var(--fg-muted)",
                            }}
                          >
                            {tpl.publisher}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px]" style={{ color: "var(--fg-muted)" }}>
                          {tpl.layoutSummary} · <span className="font-mono">{tpl.documentClass}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 md:col-span-7">
                <div
                  className="rounded-lg p-3 text-xs space-y-1"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="font-semibold">{activePublisher.name}</div>
                  <p style={{ color: "var(--fg-muted)" }}>{activePublisher.description}</p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium">Manuscript Title</span>
                    <input
                      type="text"
                      value={manuscriptTitle}
                      onChange={(e) => setManuscriptTitle(e.target.value)}
                      className="ui-control w-full rounded-md px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium">Author</span>
                    <input
                      type="text"
                      value={manuscriptAuthor}
                      onChange={(e) => setManuscriptAuthor(e.target.value)}
                      className="ui-control w-full rounded-md px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium">Citation Style ({CITATION_STYLES.length})</span>
                    <select
                      value={selectedCitationId}
                      onChange={(e) => setSelectedCitationId(e.target.value)}
                      className="ui-control w-full rounded-md px-2 py-1.5 text-xs"
                    >
                      {CITATION_STYLES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.exampleInText}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium">Target File Path</span>
                    <input
                      type="text"
                      value={filename}
                      onChange={(e) => setFilename(e.target.value)}
                      className="ui-control w-full rounded-md px-2.5 py-1.5 font-mono text-xs"
                    />
                  </label>
                </div>

                <pre
                  className="max-h-48 overflow-auto rounded-lg p-3 font-mono text-[11px]"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                    color: "var(--fg-muted)",
                  }}
                >
                  {generateLatexDocument(
                    activePublisher.id,
                    selectedCitationId,
                    manuscriptTitle,
                    manuscriptAuthor
                  ).slice(0, 1200)}
                </pre>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy || !activeWorkspace}
                    onClick={() =>
                      void createFileInWorkspace(
                        filename,
                        generateLatexDocument(
                          activePublisher.id,
                          selectedCitationId,
                          manuscriptTitle,
                          manuscriptAuthor
                        )
                      )
                    }
                    className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                  >
                    <FilePlus2 className="h-3.5 w-3.5" /> Create LaTeX Manuscript
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "decks" && activeDeck && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-5">
                <div className="text-[11px] font-semibold uppercase" style={{ color: "var(--fg-muted)" }}>
                  Decks &amp; Posters ({PRESENTATION_TEMPLATES.length})
                </div>
                {PRESENTATION_TEMPLATES.map((deck) => {
                  const active = deck.id === selectedDeckId;
                  return (
                    <button
                      key={deck.id}
                      type="button"
                      onClick={() => {
                        setSelectedDeckId(deck.id);
                        setDeckFilename(deck.suggestedFilename);
                      }}
                      className="w-full rounded-lg p-2.5 text-left text-xs"
                      style={{
                        backgroundColor: active ? "var(--bg-window)" : "transparent",
                        border: active
                          ? "1px solid var(--accent)"
                          : "1px solid var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{deck.title}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] uppercase"
                          style={{
                            backgroundColor: "var(--bg-sidebar)",
                            color: "var(--fg-muted)",
                          }}
                        >
                          {deck.category}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px]" style={{ color: "var(--fg-muted)" }}>
                        {deck.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 md:col-span-7">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium">Target Deck File Path</span>
                  <input
                    type="text"
                    value={deckFilename}
                    onChange={(e) => setDeckFilename(e.target.value)}
                    className="ui-control w-full rounded-md px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>

                <pre
                  className="max-h-72 overflow-auto rounded-lg p-3 font-mono text-[11px]"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                    color: "var(--fg-muted)",
                  }}
                >
                  {activeDeck.content}
                </pre>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy || !activeWorkspace}
                    onClick={() => void createFileInWorkspace(deckFilename, activeDeck.content)}
                    className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                  >
                    <Presentation className="h-3.5 w-3.5" /> Create Presentation File
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "scaffold" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div
                className="space-y-3 rounded-xl p-4"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-2 font-semibold text-xs">
                  <FolderGit2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  <span>RStudio Project Manifest (.Rproj)</span>
                </div>
                <label className="block space-y-1 text-xs">
                  <span>Filename</span>
                  <input
                    type="text"
                    value={rprojName}
                    onChange={(e) => setRprojName(e.target.value)}
                    className="ui-control w-full rounded-md px-2 py-1 font-mono text-xs"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="space-y-1">
                    <span>Spaces per Tab</span>
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={rprojSpaces}
                      onChange={(e) => setRprojSpaces(Number.parseInt(e.target.value || "2", 10))}
                      className="ui-control w-full rounded-md px-2 py-1 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Restore Workspace</span>
                    <select
                      value={rprojRestore}
                      onChange={(e) =>
                        setRprojRestore(e.target.value as "No" | "Yes" | "Default")
                      }
                      className="ui-control w-full rounded-md px-2 py-1 text-xs"
                    >
                      <option value="No">No (Recommended)</option>
                      <option value="Default">Default</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </label>
                </div>
                <button
                  type="button"
                  disabled={busy || !activeWorkspace}
                  onClick={() =>
                    void createFileInWorkspace(
                      rprojName.endsWith(".Rproj") ? rprojName : `${rprojName}.Rproj`,
                      generateRprojContent({
                        restoreWorkspace: rprojRestore,
                        saveWorkspace: "No",
                        numSpacesForTab: rprojSpaces,
                      })
                    )
                  }
                  className="w-full rounded-md py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  Create .Rproj File
                </button>
              </div>

              <div
                className="space-y-3 rounded-xl p-4"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-2 font-semibold text-xs">
                  <FileText className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  <span>WYSIWYG Rich Text Document (.rtf)</span>
                </div>
                <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  Opens automatically in the Apple TextEdit-style WYSIWYG Rich Text Editor with formatting bar.
                </p>
                <label className="block space-y-1 text-xs">
                  <span>Filename</span>
                  <input
                    type="text"
                    value={rtfName}
                    onChange={(e) => setRtfName(e.target.value)}
                    className="ui-control w-full rounded-md px-2 py-1 font-mono text-xs"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span>Initial Document Heading</span>
                  <input
                    type="text"
                    value={rtfTitle}
                    onChange={(e) => setRtfTitle(e.target.value)}
                    className="ui-control w-full rounded-md px-2 py-1 text-xs"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || !activeWorkspace}
                  onClick={() =>
                    void createFileInWorkspace(
                      rtfName.endsWith(".rtf") ? rtfName : `${rtfName}.rtf`,
                      createStarterRtf(rtfTitle)
                    )
                  }
                  className="w-full rounded-md py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  Create .rtf Document
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
