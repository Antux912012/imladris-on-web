// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Lock,
  Mic,
  Palette,
  SlidersHorizontal,
  Volume2,
  X,
} from "lucide-react";
import {
  GNOME_ACCENT_COLORS,
  THEME_PALETTES,
  type WorkbenchMode,
} from "@imladris/shared";
import { useWorkspaceStore } from "../state/workspaceStore";

export function PreferencesModal() {
  const {
    showPreferencesModal,
    setShowPreferencesModal,
    paletteId,
    setPaletteId,
    accentColor,
    setAccentColor,
    eyeFriendlySepia,
    setEyeFriendlySepia,
    editorFontSize,
    setEditorFontSize,
    workbenchMode,
    setWorkbenchMode,
    gridTopology,
    setGridTopology,
    phiLock,
    setPhiLock,
    docContent,
    setDocContent,
    setShowOnboardingTourModal,
  } = useWorkspaceStore();

  const [showAllPalettes, setShowAllPalettes] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [speechStatus, setSpeechStatus] = useState("");

  function toggleHighContrast() {
    const next = !highContrast;
    setHighContrast(next);
    if (next) {
      document.documentElement.style.filter = "contrast(1.18)";
    } else {
      document.documentElement.style.filter = "";
    }
  }

  function handleReadDocument() {
    if (!("speechSynthesis" in window)) {
      setSpeechStatus("Browser speech synthesis is unavailable.");
      return;
    }
    window.speechSynthesis.cancel();
    const snippet = (docContent || "").trim().slice(0, 4000);
    if (!snippet) {
      setSpeechStatus("Document is empty.");
      return;
    }
    const utter = new SpeechSynthesisUtterance(snippet);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    setSpeechStatus("Reading document aloud…");
    window.speechSynthesis.speak(utter);
  }

  function handleStopSpeech() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSpeechStatus("Speech stopped.");
  }

  function handleToggleDictation() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechStatus("Browser SpeechRecognition API is unavailable.");
      return;
    }
    if (isDictating) {
      setIsDictating(false);
      setSpeechStatus("Dictation stopped.");
      return;
    }
    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";
    rec.onresult = (ev: any) => {
      const transcript = ev?.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setDocContent(docContent ? `${docContent}\n${transcript}` : transcript);
        setSpeechStatus(`Dictated: "${transcript}"`);
      }
      setIsDictating(false);
    };
    rec.onerror = () => {
      setIsDictating(false);
      setSpeechStatus("Microphone dictation error or permission denied.");
    };
    rec.onend = () => setIsDictating(false);
    setIsDictating(true);
    setSpeechStatus("Listening for dictation…");
    rec.start();
  }

  useEffect(() => {
    if (!showPreferencesModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowPreferencesModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showPreferencesModal, setShowPreferencesModal]);

  if (!showPreferencesModal) return null;

  const visiblePalettes = showAllPalettes
    ? THEME_PALETTES
    : THEME_PALETTES.filter((p) => p.featured || p.id === paletteId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowPreferencesModal(false)}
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
            <SlidersHorizontal className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Preferences &amp; Appearance</span>
          </div>
          <button
            type="button"
            onClick={() => setShowPreferencesModal(false)}
            aria-label="Close"
            className="ui-hover rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {/* 18 Ptyxis / Rewaita Color Palettes */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4" style={{ color: "var(--accent)" }} />
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide">
                    Color Palette ({THEME_PALETTES.length} Rewaita / Ptyxis Schemes)
                  </h3>
                  <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                    Applies surface, sidebar, header, and editor colors immediately.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAllPalettes((v) => !v)}
                className="ui-control flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium"
              >
                {showAllPalettes ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" /> Show Featured (6)
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" /> Show All Palettes ({THEME_PALETTES.length})
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {visiblePalettes.map((pal) => {
                const isActive = pal.id === paletteId;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => setPaletteId(pal.id)}
                    className="flex flex-col gap-2 rounded-xl p-2.5 text-left transition-transform hover:scale-[1.01]"
                    style={{
                      backgroundColor: pal.viewBg,
                      color: pal.windowFg,
                      border: isActive
                        ? "2px solid var(--accent)"
                        : `1px solid ${pal.isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.16)"}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold">{pal.name}</span>
                      {isActive && (
                        <span
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                          style={{ backgroundColor: "var(--accent)", color: "#ffffff" }}
                        >
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                    <div
                      className="rounded px-1.5 py-1 font-mono text-[10px] leading-snug opacity-85"
                      style={{ backgroundColor: pal.windowBg }}
                    >
                      The quick brown
                      <br />
                      fox jumps over
                    </div>
                    <div className="flex items-center gap-1">
                      {pal.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="h-3 flex-1 rounded-sm"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* GNOME Accent Colors */}
          <section
            className="space-y-2.5 rounded-xl p-3.5"
            style={{
              backgroundColor: "var(--bg-window)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <h3 className="text-xs font-semibold">GNOME 51 Accent Color</h3>
            <div className="flex flex-wrap items-center gap-2.5">
              {GNOME_ACCENT_COLORS.map((acc) => {
                const selected = accentColor === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccentColor(acc.id)}
                    title={acc.name}
                    aria-label={`Accent ${acc.name}`}
                    className="relative flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110"
                    style={{
                      backgroundColor: acc.hex,
                      boxShadow: selected
                        ? `0 0 0 2px var(--bg-window), 0 0 0 4px ${acc.hex}`
                        : "none",
                    }}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Reading Comfort, Editor Font, Layout, Governance */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div
              className="flex items-center justify-between rounded-xl p-3.5"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="flex items-start gap-2">
                <Eye className="mt-0.5 h-4 w-4" style={{ color: "var(--accent)" }} />
                <div>
                  <div className="text-xs font-semibold">Eye-Friendly Sepia Mode</div>
                  <div className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                    Warm paper tint to reduce glare during long sessions.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={eyeFriendlySepia}
                onChange={(e) => setEyeFriendlySepia(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
              />
            </div>

            <div
              className="flex items-center justify-between rounded-xl p-3.5"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="flex items-start gap-2">
                <Lock className="mt-0.5 h-4 w-4" style={{ color: "var(--warning)" }} />
                <div>
                  <div className="text-xs font-semibold">PHI / PII Data Lock</div>
                  <div className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                    Restricts Elrond AI cloud transmission &amp; enforces local-only mode.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={phiLock}
                onChange={(e) => setPhiLock(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
              />
            </div>

            <div
              className="space-y-2 rounded-xl p-3.5"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Editor Font Size</span>
                <span className="font-mono">{editorFontSize.toFixed(1)} px</span>
              </div>
              <input
                type="range"
                min={10}
                max={22}
                step={0.5}
                value={editorFontSize}
                onChange={(e) => setEditorFontSize(Number.parseFloat(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div
              className="space-y-2 rounded-xl p-3.5"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="text-xs font-semibold">Workbench Layout</div>
              <div className="flex gap-1.5">
                {(
                  [
                    { label: "4-Quad", mode: "rstudio" as WorkbenchMode, grid: "quad4" as const },
                    { label: "6-Quad Ultrawide", mode: "rstudio" as WorkbenchMode, grid: "quad6" as const },
                    { label: "Focus", mode: "focus" as WorkbenchMode, grid: gridTopology },
                  ]
                ).map((opt) => {
                  const active =
                    workbenchMode === opt.mode &&
                    (opt.mode === "focus" || gridTopology === opt.grid);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setWorkbenchMode(opt.mode);
                        if (opt.mode !== "focus") setGridTopology(opt.grid);
                      }}
                      className="flex-1 rounded-md px-2 py-1 text-[11px] font-medium"
                      style={{
                        backgroundColor: active ? "var(--accent)" : "var(--bg-surface)",
                        color: active ? "var(--accent-fg)" : "var(--fg-primary)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section
            className="space-y-3 rounded-xl p-4"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Volume2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
                <span>Accessibility &amp; Speech (WCAG, TTS &amp; STT)</span>
              </div>
              {speechStatus && (
                <span className="text-[11px]" style={{ color: "var(--fg-muted)" }} role="status" aria-live="polite">
                  {speechStatus}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={isSpeaking ? handleStopSpeech : handleReadDocument}
                className="ui-control flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {isSpeaking ? "Stop Reading" : "Read Document Aloud (TTS)"}
              </button>
              <button
                type="button"
                onClick={handleToggleDictation}
                className="ui-control flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium"
              >
                <Mic className="h-3.5 w-3.5" />
                {isDictating ? "Listening…" : "Voice Dictation (STT)"}
              </button>
              <button
                type="button"
                onClick={toggleHighContrast}
                aria-pressed={highContrast}
                className="ui-control rounded-md px-3 py-1.5 text-xs font-medium"
              >
                {highContrast ? "WCAG High Contrast: ON" : "WCAG High Contrast: OFF"}
              </button>
            </div>
          </section>

          <div
            className="flex items-center justify-between rounded-xl px-4 py-3"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2 text-xs">
              <Compass className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>Want a quick guided tour of Imladris studios and shortcuts?</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowPreferencesModal(false);
                setShowOnboardingTourModal(true);
              }}
              className="ui-control rounded-md px-3 py-1 text-xs font-medium"
            >
              Relaunch Feature Tour
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
