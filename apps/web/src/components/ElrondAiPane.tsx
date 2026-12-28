// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  FileDiff,
  Lock,
  Send,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { api, isBrowserStandaloneMode } from "../lib/api";
import { useWorkspaceStore } from "../state/workspaceStore";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface DirectEditProposal {
  original: string;
  proposed: string;
  diffSummary: string;
  preservedOptions: string[];
  replaceWholeDoc: boolean;
}

const STARTER_PROMPTS = [
  "Summarize key statistical findings in publication tone",
  "Review equations and notation for consistency",
  "Add error handling and comments to active R/Python chunk",
  "Draft a concise Methods subsection for this analysis",
];

function computeSideBySideLines(before: string, after: string) {
  const a = before.split("\n");
  const b = after.split("\n");
  const max = Math.max(a.length, b.length);
  const rows: Array<{ kind: "same" | "del" | "add"; text: string }> = [];
  for (let i = 0; i < max; i++) {
    if (a[i] === b[i] && a[i] !== undefined) {
      rows.push({ kind: "same", text: a[i]! });
    } else {
      if (a[i] !== undefined) rows.push({ kind: "del", text: a[i]! });
      if (b[i] !== undefined) rows.push({ kind: "add", text: b[i]! });
    }
  }
  return rows;
}

export function ElrondAiPane() {
  const {
    docContent,
    activeFilePath,
    phiLock,
    setPhiLock,
    insertIntoEditor,
    replaceEditorContent,
    getEditorSelection,
    replaceEditorSelection,
    setShowDemoUpgradeModal,
    elrondDirectEditNonce,
    appendConsole,
  } = useWorkspaceStore();

  const [mode, setMode] = useState<"chat" | "direct">("chat");
  const [provider, setProvider] = useState<"local" | "cloud">("local");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [temperature, setTemperature] = useState(0.2);
  const [includeDocContext, setIncludeDocContext] = useState(true);
  const [busy, setBusy] = useState(false);

  const contextExcerpt = docContent.slice(0, 2000);

  // Direct Editor Writing state
  const [directInstruction, setDirectInstruction] = useState("");
  const [proposal, setProposal] = useState<DirectEditProposal | null>(null);
  const [directError, setDirectError] = useState<string | null>(null);

  useEffect(() => {
    if (elrondDirectEditNonce > 0) {
      setMode("direct");
    }
  }, [elrondDirectEditNonce]);

  async function sendChatPrompt(promptText: string) {
    if (!promptText.trim() || busy) return;
    const clean = promptText.trim();
    setInput("");
    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: clean },
    ];
    setMessages(nextMessages);
    if (isBrowserStandaloneMode()) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Elrond AI runs locally via llama.cpp / Ollama in Imladris Desktop or on your self-hosted Imladris on Web server. Switch to Direct Edit to preview #| Quarto option-preserving diffs!",
        },
      ]);
      setShowDemoUpgradeModal(true);
      return;
    }
    setBusy(true);
    try {
      const systemContent = includeDocContext
        ? `You are Elrond, a scientific writing and data analysis assistant inside Imladris. Current document excerpt:\n${contextExcerpt}`
        : "You are Elrond, a scientific writing and data analysis assistant inside Imladris.";
      const res = await api.chatAi(
        [
          {
            role: "system",
            content: systemContent,
          },
          ...nextMessages,
        ],
        phiLock ? "local" : provider,
        undefined,
        { temperature, phiLock }
      );
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.reply },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Elrond AI unavailable: ${
            err instanceof Error ? err.message : "Error"
          }`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    await sendChatPrompt(input);
  }

  async function handleDirectEdit(e: FormEvent) {
    e.preventDefault();
    if (!directInstruction.trim() || busy) return;
    const sel = getEditorSelection();
    const hasSelection = sel.text.trim().length > 0;
    const targetCode = hasSelection ? sel.text : docContent;
    const ext = (activeFilePath?.split(".").pop() ?? "qmd").toLowerCase();
    const lang =
      ext === "py" ? "python" : ext === "r" ? "r" : ext === "tex" ? "latex" : "quarto";

    setBusy(true);
    setDirectError(null);
    setProposal(null);
    try {
      const res = await api.directEditAi({
        instruction: directInstruction.trim(),
        code: targetCode,
        language: lang,
        provider: phiLock ? "local" : provider,
        temperature,
        phiLock,
      });
      setProposal({
        original: targetCode,
        proposed: res.editedCode,
        diffSummary: res.diffSummary,
        preservedOptions: res.preservedOptions,
        replaceWholeDoc: !hasSelection,
      });
    } catch (err) {
      setDirectError(err instanceof Error ? err.message : "Direct edit failed");
    } finally {
      setBusy(false);
    }
  }

  function handleApplyProposal() {
    if (!proposal) return;
    if (proposal.replaceWholeDoc) {
      replaceEditorContent(proposal.proposed);
    } else {
      replaceEditorSelection(proposal.proposed);
    }
    appendConsole("info", `Applied Elrond Direct Edit (${proposal.diffSummary}).`);
    setProposal(null);
    setDirectInstruction("");
  }

  return (
    <div
      className="flex h-full flex-col"
      style={{ backgroundColor: "var(--bg-surface)" }}
    >
      {/* Top Toolbar: Chat / Direct Edit + Temperature + PHI Lock */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px]"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode("chat")}
            className="flex items-center gap-1 rounded px-2 py-0.5 font-medium"
            style={{
              backgroundColor: mode === "chat" ? "var(--bg-surface)" : "transparent",
              color: mode === "chat" ? "var(--accent)" : "var(--fg-muted)",
            }}
          >
            <Sparkles className="h-3 w-3" /> Chat
          </button>
          <button
            type="button"
            onClick={() => setMode("direct")}
            className="flex items-center gap-1 rounded px-2 py-0.5 font-medium"
            style={{
              backgroundColor: mode === "direct" ? "var(--bg-surface)" : "transparent",
              color: mode === "direct" ? "var(--accent)" : "var(--fg-muted)",
            }}
            title="Direct Editor Writing with Inline Diff (Ctrl+Shift+E)"
          >
            <Wand2 className="h-3 w-3" /> Direct Edit
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={phiLock ? "local" : provider}
            disabled={phiLock}
            onChange={(e) => setProvider(e.target.value as "local" | "cloud")}
            title={
              phiLock
                ? "PHI/PII Lock forces local-only inference"
                : "Select AI inference provider"
            }
            className="rounded px-1.5 py-0.5 text-[11px] outline-none disabled:opacity-60"
            style={{
              backgroundColor: "var(--bg-window)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <option value="local">Local AI</option>
            <option value="cloud">Cloud AI</option>
          </select>
          <label className="flex items-center gap-1" title="Sampling Temperature">
            <span style={{ color: "var(--fg-muted)" }}>T={temperature.toFixed(1)}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={temperature}
              onChange={(e) => setTemperature(Number.parseFloat(e.target.value))}
              className="w-12 accent-[var(--accent)]"
            />
          </label>
          <button
            type="button"
            onClick={() => setPhiLock(!phiLock)}
            title="Toggle PHI/PII Data Lock (enforces local-only inference)"
            className="flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold"
            style={{
              backgroundColor: phiLock ? "rgba(230, 97, 0, 0.16)" : "transparent",
              color: phiLock ? "var(--warning)" : "var(--fg-muted)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <Lock className="h-3 w-3" /> {phiLock ? "PHI Locked" : "Local"}
          </button>
        </div>
      </div>

      {mode === "chat" ? (
        <>
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
            {messages.length === 0 ? (
              <div className="space-y-2.5">
                <div
                  className="flex items-center gap-1.5 text-xs"
                  style={{ color: "var(--fg-muted)" }}
                >
                  <Sparkles className="h-3.5 w-3.5" /> Ask Elrond to draft sections,
                  review math, or debug chunks.
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_PROMPTS.map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => void sendChatPrompt(pill)}
                      className="ui-control rounded-full px-2.5 py-1 text-left text-[11px]"
                    >
                      {pill}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className="space-y-1.5 rounded-lg p-2.5 text-xs"
                  style={{
                    backgroundColor:
                      m.role === "user" ? "var(--bg-sidebar)" : "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="font-semibold capitalize">{m.role}</div>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                  {m.role === "assistant" && (
                    <button
                      type="button"
                      onClick={() => insertIntoEditor(`\n${m.content}\n`)}
                      className="rounded px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Insert into Document
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div
            className="flex shrink-0 items-center justify-between px-2.5 py-1 text-[11px]"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderTop: "1px solid var(--border-subtle)",
              color: "var(--fg-muted)",
            }}
          >
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeDocContext}
                onChange={(e) => setIncludeDocContext(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>
                Include active doc context ({contextExcerpt.length.toLocaleString()} chars
                {docContent.length > 2000 ? ` of ${docContent.length.toLocaleString()}` : ""})
              </span>
            </label>
          </div>

          <form
            onSubmit={handleSend}
            className="flex shrink-0 gap-1.5 p-2"
            style={{ borderTop: "1px solid var(--border-subtle)" }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
              placeholder="Ask Elrond AI..."
              className="flex-1 rounded px-2.5 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            />
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3 text-xs space-y-2.5">
          <div style={{ color: "var(--fg-muted)" }}>
            <strong style={{ color: "var(--fg-primary)" }}>
              Direct Editor Writing (Ctrl+Shift+E):
            </strong>{" "}
            Select text in the editor (or leave unselected for active document), describe your
            change, and review the inline diff before applying. Preserves <code>#|</code> Quarto
            chunk options automatically.
          </div>

          <form onSubmit={handleDirectEdit} className="flex gap-1.5">
            <input
              type="text"
              value={directInstruction}
              onChange={(e) => setDirectInstruction(e.target.value)}
              disabled={busy}
              placeholder="e.g. Vectorize this loop and add ggplot2 theme_minimal()"
              className="ui-control flex-1 rounded px-2.5 py-1.5 text-xs outline-none"
            />
            <button
              type="submit"
              disabled={busy || !directInstruction.trim()}
              className="flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              <FileDiff className="h-3.5 w-3.5" /> {busy ? "Drafting..." : "Propose Diff"}
            </button>
          </form>

          {directError && (
            <div className="text-xs" style={{ color: "var(--danger)" }}>
              {directError}
            </div>
          )}

          {proposal && (
            <div
              className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-sidebar)",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <span className="font-mono font-semibold">{proposal.diffSummary}</span>
                {proposal.preservedOptions.length > 0 && (
                  <span style={{ color: "var(--success)" }}>
                    Preserved {proposal.preservedOptions.length} #| option(s)
                  </span>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-auto p-2 font-mono text-[11px]">
                {computeSideBySideLines(proposal.original, proposal.proposed).map(
                  (row, idx) => (
                    <div
                      key={idx}
                      className="whitespace-pre-wrap px-1.5 py-0.5"
                      style={{
                        backgroundColor:
                          row.kind === "add"
                            ? "rgba(38, 162, 105, 0.16)"
                            : row.kind === "del"
                              ? "rgba(192, 28, 40, 0.16)"
                              : "transparent",
                        color:
                          row.kind === "add"
                            ? "var(--success)"
                            : row.kind === "del"
                              ? "var(--danger)"
                              : "var(--fg-primary)",
                      }}
                    >
                      {row.kind === "add" ? "+ " : row.kind === "del" ? "- " : "  "}
                      {row.text}
                    </div>
                  )
                )}
              </div>

              <div
                className="flex items-center justify-end gap-2 px-2.5 py-2"
                style={{ borderTop: "1px solid var(--border-subtle)" }}
              >
                <button
                  type="button"
                  onClick={() => setProposal(null)}
                  className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-xs"
                >
                  <X className="h-3.5 w-3.5" /> Reject
                </button>
                <button
                  type="button"
                  onClick={handleApplyProposal}
                  className="flex items-center gap-1 rounded px-3 py-1 text-xs font-semibold"
                  style={{ backgroundColor: "var(--success)", color: "#ffffff" }}
                >
                  <Check className="h-3.5 w-3.5" /> Apply Edit
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
