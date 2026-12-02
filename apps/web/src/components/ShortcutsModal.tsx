// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect } from "react";
import { Keyboard, X } from "lucide-react";
import { useWorkspaceStore } from "../state/workspaceStore";

interface ShortcutGroup {
  title: string;
  items: Array<{ keys: string[]; desc: string }>;
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Navigation & Workbench",
    items: [
      { keys: ["Ctrl", "K"], desc: "Open Scientific Command Palette" },
      { keys: ["Ctrl", "Shift", "P"], desc: "Open Scientific Command Palette (Alt)" },
      { keys: ["Ctrl", "?"], desc: "Show Keyboard Shortcuts Reference" },
      { keys: ["Ctrl", ","], desc: "Open Preferences & Color Palettes" },
      { keys: ["F1"], desc: "Open Help & Documentation Hub (word under cursor)" },
    ],
  },
  {
    title: "Scientific & Authoring Studios",
    items: [
      { keys: ["Ctrl", "M"], desc: "Open Math & Chemical Reaction Studio" },
      { keys: ["Ctrl", "Shift", "D"], desc: "Open Visual Flow & Mermaid Studio" },
      { keys: ["Ctrl", "Shift", "E"], desc: "Open Elrond AI Direct Editor Writing" },
      { keys: ["Ctrl", "Alt", "T"], desc: "Insert Markdown Table" },
      { keys: ["Ctrl", "Alt", "M"], desc: "Add Review Comment on Active Line" },
    ],
  },
  {
    title: "R, Python & Quarto Editing",
    items: [
      { keys: ["Alt", "-"], desc: "Insert R Assignment Operator ( <- )" },
      { keys: ["Ctrl", "Shift", "M"], desc: "Insert R Native Pipe Operator ( |> )" },
      { keys: ["Ctrl", "Enter"], desc: "Run Active Line / Selection" },
      { keys: ["Ctrl", "F"], desc: "Find & Replace in Editor" },
      { keys: ["Ctrl", "Z"], desc: "Undo Edit" },
      { keys: ["Ctrl", "Shift", "Z"], desc: "Redo Edit" },
    ],
  },
];

export function ShortcutsModal() {
  const { showShortcutsModal, setShowShortcutsModal } = useWorkspaceStore();

  useEffect(() => {
    if (!showShortcutsModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowShortcutsModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showShortcutsModal, setShowShortcutsModal]);

  if (!showShortcutsModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowShortcutsModal(false)}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl shadow-2xl"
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
            <Keyboard className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Keyboard Shortcuts</span>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcutsModal(false)}
            aria-label="Close"
            className="ui-hover rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <div
              key={group.title}
              className="rounded-lg p-3 space-y-2"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--accent)" }}>
                {group.title}
              </h3>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div
                    key={item.desc}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span style={{ color: "var(--fg-primary)" }}>{item.desc}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            border: "1px solid var(--border-subtle)",
                            color: "var(--fg-primary)",
                          }}
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
