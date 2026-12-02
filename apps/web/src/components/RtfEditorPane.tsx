// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Italic,
  List,
  Save,
  Strikethrough,
  Underline,
} from "lucide-react";
import { htmlToRtf, parseRtfToHtml } from "@imladris/shared";
import { api } from "../lib/api";
import { useWorkspaceStore } from "../state/workspaceStore";

const FONT_FAMILIES = [
  "Sans",
  "Serif",
  "Monospace",
  "Inter",
  "Georgia",
  "Arial",
  "Times New Roman",
  "Courier New",
];

const FONT_SIZES = ["10", "11", "12", "14", "16", "18", "20", "24", "28", "36"];

export function RtfEditorPane() {
  const {
    activeWorkspace,
    activeFilePath,
    setDocContent,
    appendConsole,
    setEditorInsertCallback,
    setEditorReplaceCallback,
  } = useWorkspaceStore();

  const editorRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const [fontFamily, setFontFamily] = useState("Sans");
  const [fontSize, setFontSize] = useState("12");
  const [fgColor, setFgColor] = useState("#2e3436");
  const [bgColor, setBgColor] = useState("#fff3a3");
  const [saving, setSaving] = useState(false);

  const readOnly =
    activeWorkspace?.role === "VIEWER" || activeWorkspace?.role === "REVIEWER";

  useEffect(() => {
    if (!activeWorkspace || !activeFilePath) return;
    let cancelled = false;
    api
      .readFile(activeWorkspace.id, activeFilePath)
      .then((res) => {
        if (cancelled) return;
        const rtf = res.content || "";
        setDocContent(rtf);
        if (editorRef.current) {
          editorRef.current.innerHTML = parseRtfToHtml(rtf);
        }
      })
      .catch(() => {
        if (!cancelled) appendConsole("stderr", `Failed to load ${activeFilePath}`);
      });

    return () => {
      cancelled = true;
    };
  }, [activeWorkspace?.id, activeFilePath, setDocContent, appendConsole]);

  function persistCurrentHtml(immediate = false) {
    if (!activeWorkspace || !activeFilePath || !editorRef.current || readOnly) return;
    const html = editorRef.current.innerHTML;
    const rtf = htmlToRtf(html);
    setDocContent(rtf);

    const doSave = async () => {
      setSaving(true);
      try {
        await api.writeFile(activeWorkspace.id, { path: activeFilePath, content: rtf });
      } catch (err) {
        appendConsole(
          "stderr",
          err instanceof Error ? err.message : "Failed to save RTF file"
        );
      } finally {
        setSaving(false);
      }
    };

    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    if (immediate) {
      void doSave();
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        void doSave();
      }, 450);
    }
  }

  useEffect(() => {
    setEditorInsertCallback((snippet: string) => {
      if (readOnly || !editorRef.current) return;
      editorRef.current.focus();
      document.execCommand("insertText", false, snippet);
      persistCurrentHtml(false);
    });
    setEditorReplaceCallback((content: string) => {
      if (readOnly || !editorRef.current) return;
      editorRef.current.innerHTML = parseRtfToHtml(content);
      setDocContent(content);
    });
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      setEditorInsertCallback(null);
      setEditorReplaceCallback(null);
    };
  }, [readOnly, activeWorkspace?.id, activeFilePath]);

  function execFormat(command: string, value?: string) {
    if (readOnly || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, value);
    persistCurrentHtml(false);
  }

  function applyFontSizePt(pt: string) {
    setFontSize(pt);
    if (readOnly || !editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const span = document.createElement("span");
      span.style.fontSize = `${pt}pt`;
      try {
        sel.getRangeAt(0).surroundContents(span);
      } catch {
        document.execCommand("fontSize", false, "3");
      }
      persistCurrentHtml(false);
    }
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-surface)" }}
    >
      {/* Apple TextEdit-style WYSIWYG Formatting Bar */}
      <div
        className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto px-2.5 py-1.5 text-xs"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <select
          aria-label="Font Family"
          value={fontFamily}
          disabled={readOnly}
          onChange={(e) => {
            setFontFamily(e.target.value);
            execFormat("fontName", e.target.value);
          }}
          className="ui-control rounded px-1.5 py-0.5 text-xs"
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        <select
          aria-label="Font Size"
          value={fontSize}
          disabled={readOnly}
          onChange={(e) => applyFontSizePt(e.target.value)}
          className="ui-control rounded px-1.5 py-0.5 text-xs"
        >
          {FONT_SIZES.map((s) => (
            <option key={s} value={s}>
              {s} pt
            </option>
          ))}
        </select>

        <span className="mx-1 h-4 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />

        <button
          type="button"
          onClick={() => execFormat("bold")}
          title="Bold (Ctrl+B)"
          className="ui-hover rounded p-1"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("italic")}
          title="Italic (Ctrl+I)"
          className="ui-hover rounded p-1"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("underline")}
          title="Underline (Ctrl+U)"
          className="ui-hover rounded p-1"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("strikeThrough")}
          title="Strikethrough"
          className="ui-hover rounded p-1"
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />

        <label className="flex cursor-pointer items-center gap-1 text-[11px]" title="Text Color">
          <span>A</span>
          <input
            type="color"
            value={fgColor}
            disabled={readOnly}
            onChange={(e) => {
              setFgColor(e.target.value);
              execFormat("foreColor", e.target.value);
            }}
            className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>

        <label className="flex cursor-pointer items-center gap-1 text-[11px]" title="Highlight Color">
          <span>Hi</span>
          <input
            type="color"
            value={bgColor}
            disabled={readOnly}
            onChange={(e) => {
              setBgColor(e.target.value);
              execFormat("hiliteColor", e.target.value);
            }}
            className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>

        <span className="mx-1 h-4 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />

        <button
          type="button"
          onClick={() => execFormat("justifyLeft")}
          title="Align Left"
          className="ui-hover rounded p-1"
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("justifyCenter")}
          title="Align Center"
          className="ui-hover rounded p-1"
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("justifyRight")}
          title="Align Right"
          className="ui-hover rounded p-1"
        >
          <AlignRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("justifyFull")}
          title="Justify"
          className="ui-hover rounded p-1"
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("insertUnorderedList")}
          title="Bullet List"
          className="ui-hover rounded p-1"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => execFormat("removeFormat")}
          title="Clear Formatting"
          className="ui-hover rounded p-1"
        >
          <Eraser className="h-3.5 w-3.5" />
        </button>

        <div className="flex-1" />

        <button
          type="button"
          disabled={readOnly || saving}
          onClick={() => persistCurrentHtml(true)}
          className="ui-control flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
        >
          <Save className="h-3 w-3" /> {saving ? "Saving..." : "Save RTF"}
        </button>
      </div>

      {/* Paper Canvas */}
      <div className="min-h-0 flex-1 overflow-y-auto p-6" style={{ backgroundColor: "var(--bg-window)" }}>
        <div
          ref={editorRef}
          contentEditable={!readOnly}
          suppressContentEditableWarning
          onInput={() => persistCurrentHtml(false)}
          className="mx-auto min-h-full max-w-3xl rounded-xl p-8 text-sm leading-relaxed shadow-sm outline-none"
          style={{
            backgroundColor: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            color: "var(--fg-primary)",
          }}
        />
      </div>
    </div>
  );
}
