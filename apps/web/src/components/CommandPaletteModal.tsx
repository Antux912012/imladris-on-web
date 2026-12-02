// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Code2,
  Compass,
  FilePlus2,
  FlaskConical,
  GitBranch,
  HelpCircle,
  History,
  Keyboard,
  LayoutGrid,
  Network,
  Palette,
  Search,
  Share2,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
} from "lucide-react";
import { THEME_PALETTES } from "@imladris/shared";
import { useWorkspaceStore } from "../state/workspaceStore";

interface PaletteCommand {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPaletteModal() {
  const {
    showCommandPaletteModal,
    setShowCommandPaletteModal,
    setWorkbenchMode,
    setGridTopology,
    clearConsole,
    insertIntoEditor,
    setActiveTopRightTab,
    setActiveRightTab,
    setShowPreferencesModal,
    setShowShortcutsModal,
    setShowOnboardingTourModal,
    openQualModal,
    openScientificModal,
    setShowMathChemModal,
    setShowMermaidModal,
    setShowTemplatesModal,
    openHelpHub,
    setShowHistoryModal,
    setShowShareModal,
    setShowPluginModal,
    setPaletteId,
    requestElrondDirectEdit,
    activeFilePath,
    setDataGridTarget,
  } = useWorkspaceStore();

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const commands = useMemo<PaletteCommand[]>(() => {
    const base: PaletteCommand[] = [
      {
        id: "qual.studio",
        title: "Qualitative Analysis & Cytoscape Studio",
        subtitle: "Codebook, {.qual} spans, Evidence Matrix, CX2/GraphML network & ALCOA+ audit",
        category: "Scientific",
        icon: Network,
        run: () => openQualModal("codebook"),
      },
      {
        id: "qual.biostats",
        title: "Qualitative Biostatistics & IRR Dashboard",
        subtitle: "Cohen's Kappa, Fleiss' Kappa, Krippendorff's Alpha, Fisher's Exact & Saturation",
        category: "Scientific",
        icon: Network,
        run: () => openQualModal("biostats"),
      },
      {
        id: "bridge.elbereth",
        title: "Elbereth Clinical Biostatistics Studio",
        subtitle: "ICH E9 sample size, SVG power curves, CDISC ADSL Table 1 & ADTTE KM/Cox",
        category: "Scientific",
        icon: FlaskConical,
        run: () => openScientificModal("elbereth"),
      },
      {
        id: "bridge.yavanna",
        title: "Yavanna Bio-Entity & RT-qPCR Studio",
        subtitle: "Oligo Tm/GC%/MW/RevComp, ΔΔCt fold-change, UniProtKB & Ensembl resolver",
        category: "Scientific",
        icon: FlaskConical,
        run: () => openScientificModal("yavanna"),
      },
      {
        id: "bridge.taniquetil",
        title: "Taniquetil AlphaFold Structural Bridge",
        subtitle: "Protein structure pLDDT confidence tracks & bio3d / biotite snippets",
        category: "Scientific",
        icon: FlaskConical,
        run: () => openScientificModal("taniquetil"),
      },
      {
        id: "bridge.arekyer",
        title: "Arekyer Galaxy Project Bridge",
        subtitle: "Browse Galaxy histories/datasets & inject httr2 / pandas retrieval chunks",
        category: "Scientific",
        icon: FlaskConical,
        run: () => openScientificModal("arekyer"),
      },
      {
        id: "studio.mathchem",
        title: "Math & Chemical Reaction Studio",
        subtitle: "Natural notation to LaTeX math & mhchem \\ce{...} with live KaTeX preview",
        category: "Authoring",
        shortcut: "Ctrl+M",
        icon: Sigma,
        run: () => setShowMathChemModal(true),
      },
      {
        id: "studio.mermaid",
        title: "Visual Flow & Mermaid Studio",
        subtitle: "Bi-directional visual node/edge graph editor & Mermaid chunk generator",
        category: "Authoring",
        shortcut: "Ctrl+Shift+D",
        icon: GitBranch,
        run: () => setShowMermaidModal(true),
      },
      {
        id: "studio.templates",
        title: "Academic Templates & Scaffolder",
        subtitle: "Top 10 LaTeX publishers, Beamer/Marp/RevealJS/Typst decks, .Rproj & .rtf",
        category: "Authoring",
        icon: FilePlus2,
        run: () => setShowTemplatesModal(true),
      },
      {
        id: "studio.help",
        title: "Help & Documentation Hub (11 Manuals)",
        subtitle: "Offline-first R, Python, Quarto, LaTeX, Galaxy, Cytoscape & Bash reference",
        category: "Help",
        shortcut: "F1",
        icon: HelpCircle,
        run: () => openHelpHub(""),
      },
      {
        id: "ai.direct-edit",
        title: "Elrond AI Direct Editor Writing",
        subtitle: "Generate inline diff edits preserving #| Quarto chunk options",
        category: "AI",
        shortcut: "Ctrl+Shift+E",
        icon: Sparkles,
        run: () => requestElrondDirectEdit(),
      },
      {
        id: "view.outline",
        title: "Show Document Outline & Manuscript Stats",
        subtitle: "Headings, code chunks, cross-ref labels & word/reading-time counters",
        category: "Workspace",
        icon: BookOpen,
        run: () => setActiveTopRightTab("outline"),
      },
      {
        id: "view.datagrid",
        title: "Inspect Active File in DataGrid Viewer",
        subtitle: "Paginated 50-column tabular & bio-format (.csv, .tsv, .vcf, .bed, .gtf) viewer",
        category: "Workspace",
        icon: Table2,
        run: () => {
          if (activeFilePath) setDataGridTarget({ kind: "file", path: activeFilePath });
        },
      },
      {
        id: "layout.quad4",
        title: "Switch Layout: 4-Quadrant Workbench",
        subtitle: "Standard RStudio-style 2×2 four-quadrant layout",
        category: "Workspace",
        icon: LayoutGrid,
        run: () => {
          setWorkbenchMode("rstudio");
          setGridTopology("quad4");
        },
      },
      {
        id: "layout.quad6",
        title: "Switch Layout: 6-Quadrant Ultrawide (3×2)",
        subtitle: "Dedicated 21:9 / 34:9 ultrawide six-quadrant scientific grid",
        category: "Workspace",
        icon: LayoutGrid,
        run: () => {
          setWorkbenchMode("rstudio");
          setGridTopology("quad6");
        },
      },
      {
        id: "layout.focus",
        title: "Switch Layout: Focus Mode",
        subtitle: "Distraction-free writing with live preview",
        category: "Workspace",
        icon: LayoutGrid,
        run: () => setWorkbenchMode("focus"),
      },
      {
        id: "edit.chunk.r",
        title: "Insert R Code Chunk",
        subtitle: "Insert ```{r} block at cursor",
        category: "Editing",
        icon: Code2,
        run: () => insertIntoEditor('\n```{r}\n# R code\n```\n'),
      },
      {
        id: "edit.chunk.py",
        title: "Insert Python Code Chunk",
        subtitle: "Insert ```{python} block at cursor",
        category: "Editing",
        icon: Code2,
        run: () => insertIntoEditor('\n```{python}\n# Python code\n```\n'),
      },
      {
        id: "console.clear",
        title: "Clear Console Output",
        subtitle: "Remove all stdout/stderr entries from console",
        category: "Execution",
        icon: Trash2,
        run: () => clearConsole(),
      },
      {
        id: "pane.preview",
        title: "Focus Live Preview Pane",
        subtitle: "Switch right bottom pane to Live Preview",
        category: "Workspace",
        icon: BookOpen,
        run: () => setActiveRightTab("preview"),
      },
      {
        id: "pane.comments",
        title: "Focus Review Comments & Rebuttal Pane",
        subtitle: "Manage review threads, export Markdown rebuttals & merge .comments.json",
        category: "Workspace",
        icon: BookOpen,
        run: () => setActiveTopRightTab("comments"),
      },
      {
        id: "modal.history",
        title: "Open Revision History & Diff Viewer",
        subtitle: "Inspect SHA-256 checkpoints and restore previous versions",
        category: "Workspace",
        icon: History,
        run: () => setShowHistoryModal(true),
      },
      {
        id: "modal.share",
        title: "Share Workspace & Collaborators",
        subtitle: "Manage roles and invite tokens",
        category: "Workspace",
        icon: Share2,
        run: () => setShowShareModal(true),
      },
      {
        id: "modal.plugins",
        title: "Browse Community Plugins",
        subtitle: "View installed and community Imladris extensions",
        category: "Workspace",
        icon: Code2,
        run: () => setShowPluginModal(true),
      },
      {
        id: "app.preferences",
        title: "Preferences, 18 Color Palettes & Accent Colors",
        subtitle: "Switch Rewaita/Ptyxis palettes, Sepia mode, Font Size & PHI Lock",
        category: "Appearance",
        shortcut: "Ctrl+,",
        icon: SlidersHorizontal,
        run: () => setShowPreferencesModal(true),
      },
      {
        id: "app.shortcuts",
        title: "Keyboard Shortcuts Reference",
        subtitle: "View all workbench, R, Python, and studio shortcuts",
        category: "Help",
        shortcut: "Ctrl+?",
        icon: Keyboard,
        run: () => setShowShortcutsModal(true),
      },
      {
        id: "app.tour",
        title: "Launch Feature Tour",
        subtitle: "Walk through Imladris scientific workbench capabilities",
        category: "Help",
        icon: Compass,
        run: () => setShowOnboardingTourModal(true),
      },
    ];

    const paletteCmds: PaletteCommand[] = THEME_PALETTES.map((pal) => ({
      id: `palette.${pal.id}`,
      title: `Theme Palette: ${pal.name}`,
      subtitle: `Switch to ${pal.isDark ? "dark" : "light"} Rewaita/Ptyxis palette`,
      category: "Palette",
      icon: Palette,
      run: () => setPaletteId(pal.id),
    }));

    return [...base, ...paletteCmds];
  }, [
    activeFilePath,
    clearConsole,
    insertIntoEditor,
    openHelpHub,
    openQualModal,
    openScientificModal,
    requestElrondDirectEdit,
    setActiveRightTab,
    setActiveTopRightTab,
    setDataGridTarget,
    setGridTopology,
    setPaletteId,
    setShowHistoryModal,
    setShowMathChemModal,
    setShowMermaidModal,
    setShowOnboardingTourModal,
    setShowPluginModal,
    setShowPreferencesModal,
    setShowShareModal,
    setShowShortcutsModal,
    setShowTemplatesModal,
    setWorkbenchMode,
  ]);

  const filtered = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return commands.slice(0, 28);
    return commands
      .filter((cmd) => {
        const hay = `${cmd.title} ${cmd.subtitle} ${cmd.category} ${cmd.shortcut ?? ""}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 30);
  }, [commands, query]);

  useEffect(() => {
    if (showCommandPaletteModal) {
      setQuery("");
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [showCommandPaletteModal]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!showCommandPaletteModal) return null;

  function executeCommand(cmd: PaletteCommand) {
    setShowCommandPaletteModal(false);
    cmd.run();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16"
      onClick={() => setShowCommandPaletteModal(false)}
    >
      <div
        className="flex max-h-[75vh] w-full max-w-xl flex-col overflow-hidden rounded-xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 px-3.5 py-2.5"
          style={{
            backgroundColor: "var(--bg-header)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--fg-muted)" }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setShowCommandPaletteModal(false);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && filtered[selectedIndex]) {
                e.preventDefault();
                executeCommand(filtered[selectedIndex]!);
              }
            }}
            placeholder="Type a command, studio, template, or palette..."
            className="w-full bg-transparent text-xs outline-none"
          />
          <kbd
            className="rounded px-1.5 py-0.5 font-mono text-[10px]"
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              color: "var(--fg-muted)",
            }}
          >
            Esc
          </kbd>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: "var(--fg-muted)" }}>
              No matching commands for “{query}”.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const Icon = cmd.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeCommand(cmd)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs"
                  style={{
                    backgroundColor: isSelected ? "var(--accent)" : "transparent",
                    color: isSelected ? "var(--accent-fg)" : "var(--fg-primary)",
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{cmd.title}</div>
                      <div
                        className="truncate text-[11px]"
                        style={{
                          color: isSelected ? "var(--accent-fg)" : "var(--fg-muted)",
                          opacity: isSelected ? 0.85 : 1,
                        }}
                      >
                        {cmd.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {cmd.shortcut && (
                      <kbd
                        className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                        style={{
                          backgroundColor: isSelected
                            ? "rgba(255,255,255,0.2)"
                            : "var(--bg-sidebar)",
                          border: isSelected ? "none" : "1px solid var(--border-subtle)",
                        }}
                      >
                        {cmd.shortcut}
                      </kbd>
                    )}
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: isSelected
                          ? "rgba(255,255,255,0.18)"
                          : "var(--bg-window)",
                        color: isSelected ? "var(--accent-fg)" : "var(--fg-muted)",
                      }}
                    >
                      {cmd.category}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
