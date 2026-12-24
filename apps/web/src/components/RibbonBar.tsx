// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import {
  Bold,
  Italic,
  Heading2,
  Code2,
  Table,
  Download,
  RotateCcw,
  FilePlus2,
  Sigma,
  GitBranch,
} from "lucide-react";
import type { ExportFormat } from "@imladris/shared";
import { api, isBrowserStandaloneMode } from "../lib/api";
import { useWorkspaceStore } from "../state/workspaceStore";
import { TablePickerPopover } from "./TablePickerPopover";

export function RibbonBar() {
  const {
    activeWorkspace,
    activeFilePath,
    insertIntoEditor,
    appendConsole,
    setEnvVariables,
    setShowDemoUpgradeModal,
    setShowMathChemModal,
    setShowMermaidModal,
    setShowTemplatesModal,
  } = useWorkspaceStore();
  const [showTablePicker, setShowTablePicker] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("html");

  async function handleExport() {
    if (!activeWorkspace || !activeFilePath) return;
    if (isBrowserStandaloneMode()) {
      appendConsole(
        "info",
        `Browser Preview Mode: full ${exportFormat.toUpperCase()} export requires Imladris Desktop or self-hosted Imladris on Web.`
      );
      setShowDemoUpgradeModal(true);
      return;
    }
    appendConsole("info", `Exporting ${activeFilePath} as ${exportFormat}...`);
    try {
      const res = await api.exportDocument(
        activeWorkspace.id,
        activeFilePath,
        exportFormat
      );
      if (isBrowserStandaloneMode()) {
        appendConsole("info", `Downloaded ${activeFilePath} (${exportFormat}).`);
        return;
      }
      appendConsole(
        "info",
        `Export ready: ${res.outputRelPath} (${res.sizeBytes} bytes)`
      );
      window.open(
        `/api/workspaces/${activeWorkspace.id}/export/download?path=${encodeURIComponent(
          res.outputRelPath
        )}`,
        "_blank"
      );
    } catch (err) {
      appendConsole(
        "stderr",
        err instanceof Error ? err.message : "Export failed"
      );
    }
  }

  async function handleRestartKernel() {
    if (!activeWorkspace) return;
    if (isBrowserStandaloneMode()) {
      setShowDemoUpgradeModal(true);
      return;
    }
    try {
      await api.restartKernel(activeWorkspace.id);
      setEnvVariables([]);
      appendConsole("info", "Kernel restarted.");
    } catch (err) {
      appendConsole(
        "stderr",
        err instanceof Error ? err.message : "Kernel restart failed"
      );
    }
  }

  return (
    <div
      className="no-scrollbar flex h-9 shrink-0 items-center justify-between gap-2 overflow-x-auto px-3 text-xs"
      style={{
        backgroundColor: "var(--bg-sidebar)",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => insertIntoEditor("**bold**")}
          title="Bold"
          aria-label="Bold"
          className="ui-hover inline-flex h-6 w-6 shrink-0 items-center justify-center rounded"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => insertIntoEditor("*italic*")}
          title="Italic"
          aria-label="Italic"
          className="ui-hover inline-flex h-6 w-6 shrink-0 items-center justify-center rounded"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => insertIntoEditor("\n## Section\n")}
          title="Heading"
          aria-label="Heading"
          className="ui-hover inline-flex h-6 w-6 shrink-0 items-center justify-center rounded"
        >
          <Heading2 className="h-3.5 w-3.5" />
        </button>
        <span className="ui-toolbar-divider" aria-hidden="true" />

        <button
          type="button"
          onClick={() =>
            insertIntoEditor('\n```{python}\nprint("Hello")\n```\n')
          }
          title="Insert Python Chunk"
          className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
        >
          <Code2 className="h-3.5 w-3.5" /> Python
        </button>
        <button
          type="button"
          onClick={() =>
            insertIntoEditor('\n```{r}\nprint("Hello R")\n```\n')
          }
          title="Insert R Chunk"
          className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
        >
          <Code2 className="h-3.5 w-3.5" /> R
        </button>

        <span className="ui-toolbar-divider" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setShowMathChemModal(true)}
          title="Math & Chemical Reaction Studio (Ctrl+M)"
          className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
        >
          <Sigma className="h-3.5 w-3.5" /> Math &amp; Chem
        </button>
        <button
          type="button"
          onClick={() => setShowMermaidModal(true)}
          title="Visual Flow & Mermaid Studio (Ctrl+Shift+D)"
          className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
        >
          <GitBranch className="h-3.5 w-3.5" /> Mermaid
        </button>
        <button
          type="button"
          onClick={() => setShowTemplatesModal(true)}
          title="Publisher LaTeX Templates, Decks, .Rproj & .rtf"
          className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
        >
          <FilePlus2 className="h-3.5 w-3.5" /> Templates
        </button>
        <button
          type="button"
          onClick={() =>
            insertIntoEditor('\n::: {.callout-note}\n## Clinical Note\nKey reproducible finding.\n:::\n')
          }
          title="Insert Quarto Callout"
          className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
        >
          Callout
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowTablePicker((v) => !v)}
            title="Insert Table"
            className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
          >
            <Table className="h-3.5 w-3.5" /> Table
          </button>
          {showTablePicker && (
            <TablePickerPopover
              onInsertTable={(md) => insertIntoEditor(md)}
              onClose={() => setShowTablePicker(false)}
            />
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={handleRestartKernel}
          className="ui-hover inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Restart Kernel</span>
        </button>

        <select
          aria-label="Export format"
          value={exportFormat}
          onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
          className="ui-control h-6 rounded px-1.5 text-xs"
        >
          <option value="html">HTML</option>
          <option value="pdf">PDF</option>
          <option value="docx">DOCX</option>
          <option value="rtf">RTF</option>
          <option value="odt">ODT</option>
          <option value="odp">ODP Slides</option>
          <option value="latex">LaTeX (.tex)</option>
          <option value="revealjs">Reveal.js Slides</option>
          <option value="ipynb">Jupyter (.ipynb)</option>
          <option value="mallorn">Mallorn Bundle</option>
        </select>

        <button
          type="button"
          onClick={handleExport}
          disabled={!activeFilePath}
          className="ui-control inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 font-medium disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" /> Export
        </button>
      </div>
    </div>
  );
}
