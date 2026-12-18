// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useState } from "react";
import katex from "katex";
import { Check, Copy, FlaskConical, Plus, Sigma, X } from "lucide-react";
import {
  MATH_CHEM_PRESETS,
  chemicalToLatex,
  naturalMathToLatex,
} from "@imladris/shared";
import { useWorkspaceStore } from "../state/workspaceStore";

export function MathChemStudioModal() {
  const {
    showMathChemModal,
    setShowMathChemModal,
    insertIntoEditor,
    appendConsole,
  } = useWorkspaceStore();

  const [mode, setMode] = useState<"math" | "chemistry">("math");
  const [input, setInput] = useState("x = (-b +- sqrt(b^2 - 4*a*c)) / (2*a)");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!showMathChemModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowMathChemModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showMathChemModal, setShowMathChemModal]);

  const conversion = useMemo(() => {
    return mode === "math" ? naturalMathToLatex(input) : chemicalToLatex(input);
  }, [input, mode]);

  const renderedPreviewHtml = useMemo(() => {
    try {
      return katex.renderToString(conversion.latex || "\\;", {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return conversion.latex
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }
  }, [conversion.latex]);

  if (!showMathChemModal) return null;

  const filteredPresets = MATH_CHEM_PRESETS.filter((p) => p.mode === mode);

  function handleInsert(kind: "block" | "inline" | "equation") {
    let snippet = conversion.displayLatex;
    if (kind === "inline") {
      snippet = conversion.inlineLatex;
    } else if (kind === "equation") {
      const inner =
        mode === "chemistry" && conversion.mhchem
          ? `\\ce{${conversion.mhchem}}`
          : conversion.latex;
      snippet = `\\begin{equation}\n  ${inner}\n\\end{equation}`;
    }
    insertIntoEditor(kind === "inline" ? snippet : `\n${snippet}\n`);
    appendConsole("info", `Inserted ${mode} formula into document.`);
    setShowMathChemModal(false);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(conversion.displayLatex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowMathChemModal(false)}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl shadow-2xl"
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
            <Sigma className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Math &amp; Chemical Reaction Studio (Ctrl+M)</span>
          </div>
          <button
            type="button"
            onClick={() => setShowMathChemModal(false)}
            aria-label="Close"
            className="ui-hover rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-2 text-xs"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMode("math");
                const first = MATH_CHEM_PRESETS.find((p) => p.mode === "math");
                if (first && !input.trim()) setInput(first.naturalInput);
              }}
              className="flex items-center gap-1.5 rounded-md px-3 py-1 font-medium"
              style={{
                backgroundColor: mode === "math" ? "var(--bg-surface)" : "transparent",
                color: mode === "math" ? "var(--accent)" : "var(--fg-muted)",
                border:
                  mode === "math"
                    ? "1px solid var(--border-subtle)"
                    : "1px solid transparent",
              }}
            >
              <Sigma className="h-3.5 w-3.5" /> Natural Math → LaTeX
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("chemistry");
                const first = MATH_CHEM_PRESETS.find((p) => p.mode === "chemistry");
                if (first) setInput(first.naturalInput);
              }}
              className="flex items-center gap-1.5 rounded-md px-3 py-1 font-medium"
              style={{
                backgroundColor:
                  mode === "chemistry" ? "var(--bg-surface)" : "transparent",
                color: mode === "chemistry" ? "var(--accent)" : "var(--fg-muted)",
                border:
                  mode === "chemistry"
                    ? "1px solid var(--border-subtle)"
                    : "1px solid transparent",
              }}
            >
              <FlaskConical className="h-3.5 w-3.5" /> Chemical Reaction (\ce&#123;...&#125;)
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-xs"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy LaTeX"}
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {/* Natural Notation Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">
              {mode === "math"
                ? "Natural Math Expression (e.g. sum(i=1, n) x_i / n, sqrt(b^2 - 4*a*c))"
                : "Chemical Formula or Reaction (e.g. 2H2(g) + O2(g) ->[heat] 2H2O(l), Fe^2+ + SO4^2-)"}
            </label>
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="ui-control w-full rounded-lg p-2.5 font-mono text-xs outline-none"
            />
          </div>

          {/* Live KaTeX Visual Preview */}
          <div
            className="rounded-xl p-4"
            style={{
              backgroundColor: "var(--bg-window)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div className="mb-2 text-[10px] font-semibold uppercase" style={{ color: "var(--fg-muted)" }}>
              Live KaTeX Preview
            </div>
            <div
              className="flex min-h-[56px] items-center justify-center overflow-x-auto py-2 text-base"
              dangerouslySetInnerHTML={{ __html: renderedPreviewHtml }}
            />
          </div>

          {/* Generated LaTeX Output */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div
              className="rounded-lg p-2.5"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="mb-1 text-[10px] font-semibold uppercase" style={{ color: "var(--fg-muted)" }}>
                Display Output
              </div>
              <pre className="overflow-x-auto font-mono text-[11px]">{conversion.displayLatex}</pre>
            </div>
            <div
              className="rounded-lg p-2.5"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="mb-1 text-[10px] font-semibold uppercase" style={{ color: "var(--fg-muted)" }}>
                Inline Output
              </div>
              <pre className="overflow-x-auto font-mono text-[11px]">{conversion.inlineLatex}</pre>
            </div>
          </div>

          {/* Preset Gallery */}
          <div className="space-y-2">
            <div className="text-xs font-semibold">
              {mode === "math" ? "Mathematics" : "Chemistry"} Presets
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {filteredPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setInput(preset.naturalInput)}
                  className="ui-hover rounded-lg p-2 text-left text-xs"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="font-semibold">{preset.title}</div>
                  <div className="truncate font-mono text-[10px]" style={{ color: "var(--fg-muted)" }}>
                    {preset.naturalInput}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div
          className="flex flex-wrap items-center justify-end gap-2 px-4 py-3"
          style={{
            backgroundColor: "var(--bg-header)",
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => handleInsert("inline")}
            className="ui-control flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" /> Insert Inline ($...$)
          </button>
          <button
            type="button"
            onClick={() => handleInsert("equation")}
            className="ui-control flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" /> Insert Numbered Equation
          </button>
          <button
            type="button"
            onClick={() => handleInsert("block")}
            className="flex items-center gap-1 rounded-md px-3.5 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            <Plus className="h-3.5 w-3.5" /> Insert Display Block ($$...$$)
          </button>
        </div>
      </div>
    </div>
  );
}
