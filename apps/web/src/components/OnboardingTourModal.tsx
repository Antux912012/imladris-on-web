// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Network,
  Sparkles,
  X,
} from "lucide-react";
import { useWorkspaceStore } from "../state/workspaceStore";

const TOUR_COMPLETED_KEY = "imladris_web_onboarding_tour_done";

export function isOnboardingTourCompleted(): boolean {
  try {
    return localStorage.getItem(TOUR_COMPLETED_KEY) === "1";
  } catch {
    return true;
  }
}

export function markOnboardingTourCompleted(): void {
  try {
    localStorage.setItem(TOUR_COMPLETED_KEY, "1");
  } catch {
    // ignore
  }
}

const SLIDES = [
  {
    icon: BookOpen,
    title: "Workbench & Real-Time Collaboration",
    description:
      "Author Quarto (.qmd), R, Python, LaTeX, Markdown, and WYSIWYG Rich Text (.rtf) documents in a 4-Quad, 6-Quad Ultrawide, or Focus workspace with CRDT real-time sync, live KaTeX preview, and Document Outline.",
    highlights: [
      "18 Ptyxis/Rewaita color palettes + GNOME 51 Accent Colors & Eye-Friendly Sepia",
      "Top 10 LaTeX publisher templates (IEEE, Nature, NeurIPS, Springer) & Beamer/Marp/RevealJS decks",
      "Command Palette (Ctrl+K) and 11-Domain Help & Documentation Hub (F1)",
    ],
  },
  {
    icon: FlaskConical,
    title: "Bioconductor, Toolchains & Scientific Studios",
    description:
      "Bioconductor (BiocManager, DESeq2, GenomicRanges, limma) and Python 3.12 scientific toolchains are enabled by default alongside domain studios.",
    highlights: [
      "Elbereth: ICH E9 sample size, SVG power curves, and CDISC ADSL/ADTTE code synthesis",
      "Yavanna & Taniquetil: Oligo Tm/ΔΔCt calculators, UniProt/Ensembl lookup, AlphaFold pLDDT tracks",
      "Arekyer (Galaxy Bridge), Math & Chemistry Studio (Ctrl+M), and Visual Mermaid Studio (Ctrl+Shift+D)",
    ],
  },
  {
    icon: Network,
    title: "Qualitative Analysis & Cytoscape Bridge",
    description:
      "Conduct rigorous clinical and academic qualitative coding with ALCOA+ traceability, statistical inter-rater reliability, and interactive concept graphs.",
    highlights: [
      "Hierarchical Codebook with 1-click {.qual} span wrapping & Blinded Dual-Coding mode",
      "Cohen's Kappa, Fleiss' Kappa, Krippendorff's Alpha, Fisher's Exact & SVG Saturation Curve",
      "Interactive Concept Graph with lossless CX2 / GraphML export & local CyREST push",
    ],
  },
  {
    icon: Sparkles,
    title: "Elrond AI, Accessibility & Governance",
    description:
      "Configure local Ollama or opt-in cloud AI providers (OpenAI-compatible, Anthropic Claude) with PHI/PII scrubbing, Web Speech TTS/STT, and WCAG controls.",
    highlights: [
      "Direct Editor Writing preserves Quarto #| chunk options with side-by-side diff approval",
      "DataGrid Viewer inspects .csv, .tsv, .vcf, .bed, .gtf and live session DataFrames",
      "21 CFR Part 11 Electronic Signatures, Revision History, and Browser Standalone Mode",
    ],
  },
];

export function OnboardingTourModal() {
  const { showOnboardingTourModal, setShowOnboardingTourModal } = useWorkspaceStore();
  const [step, setStep] = useState(0);

  if (!showOnboardingTourModal) return null;

  const slide = SLIDES[step]!;
  const Icon = slide.icon;
  const isLast = step === SLIDES.length - 1;

  function handleClose() {
    markOnboardingTourCompleted();
    setShowOnboardingTourModal(false);
    setStep(0);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={handleClose}
            className="ui-hover rounded px-2 py-1 text-xs"
            style={{ color: "var(--fg-muted)" }}
          >
            Skip Tour
          </button>
          <span className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
            Imladris Feature Tour ({step + 1} / {SLIDES.length})
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close tour"
            className="ui-hover rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center overflow-y-auto px-6 py-6 text-center sm:px-8">
          <div
            className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              border: "1px solid var(--border-subtle)",
              color: "var(--accent)",
            }}
          >
            <Icon className="h-7 w-7" />
          </div>
          <h2 className="mb-2 text-lg font-bold tracking-tight">{slide.title}</h2>
          <p className="mb-5 text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
            {slide.description}
          </p>

          <div
            className="w-full space-y-2 rounded-xl p-3.5 text-left text-xs"
            style={{
              backgroundColor: "var(--bg-window)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            {slide.highlights.map((h) => (
              <div key={h} className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--success)" }}
                />
                <span>{h}</span>
              </div>
            ))}
          </div>
        </div>

        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{
            backgroundColor: "var(--bg-header)",
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="ui-control flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Previous
          </button>

          <div className="flex items-center gap-1.5">
            {SLIDES.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setStep(idx)}
                className="h-2 rounded-full transition-all"
                style={{
                  width: idx === step ? "20px" : "8px",
                  backgroundColor:
                    idx === step ? "var(--accent)" : "var(--border-subtle)",
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (isLast) handleClose();
              else setStep((s) => s + 1);
            }}
            className="flex items-center gap-1 rounded-md px-3.5 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            {isLast ? "Start Writing" : "Next"}
            {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
