// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { searchKeymap } from "@codemirror/search";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { autocompletion, type CompletionContext } from "@codemirror/autocomplete";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { yCollab } from "y-codemirror.next";
import * as Y from "yjs";
import { queryCompletions } from "@imladris/shared";
import { api, getConfiguredServerUrl, isBrowserStandaloneMode } from "../lib/api";
import { isGitHubWorkspaceId } from "../lib/githubStore";
import { useWorkspaceStore } from "../state/workspaceStore";

export function CollabEditor() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);

  const {
    user,
    activeWorkspace,
    activeFilePath,
    setDocContent,
    setCollabPeers,
    setWsConnected,
    setEditorInsertCallback,
    setEditorReplaceCallback,
    setEditorGetSelectionCallback,
    setEditorReplaceSelectionCallback,
    setEditorJumpToLineCallback,
    setEditorGetWordUnderCursorCallback,
  } = useWorkspaceStore();

  useEffect(() => {
    const host = containerRef.current;
    if (!host || !activeWorkspace || !activeFilePath || !user) return;

    const standalone = isBrowserStandaloneMode();
    const isGitHubWs = isGitHubWorkspaceId(activeWorkspace.id);
    const readOnly =
      activeWorkspace.role === "VIEWER" || activeWorkspace.role === "REVIEWER";

    const completionSource = (context: CompletionContext) => {
      const word = context.matchBefore(/[\w.@$]+/);
      if (!word || (word.from === word.to && !context.explicit)) return null;
      const env = useWorkspaceStore.getState().envVariables;
      const text = context.state.doc.toString();
      const line = context.state.doc.lineAt(context.pos);
      const lineBeforeCursor = line.text.slice(0, context.pos - line.from);
      const lower = activeFilePath.toLowerCase();
      const lang = lower.endsWith(".py")
        ? "python"
        : lower.endsWith(".r")
          ? "r"
          : lower.endsWith(".tex")
            ? "latex"
            : lower.endsWith(".html")
              ? "html"
              : lower.endsWith(".sh")
                ? "bash"
                : "quarto";
      const items = queryCompletions({
        language: lang,
        prefix: word.text,
        documentText: text,
        lineBeforeCursor,
        environment: env,
      });
      if (items.length === 0) return null;
      return {
        from: word.from,
        options: items.map((it) => ({
          label: it.label,
          type: it.kind,
          detail: it.detail,
        })),
      };
    };

    const langExt = activeFilePath.endsWith(".py") ? python() : markdown();

    const rShortcutKeymap = keymap.of([
      {
        key: "Alt--",
        run: (v) => {
          if (readOnly) return false;
          const sel = v.state.selection.main;
          v.dispatch({
            changes: { from: sel.from, to: sel.to, insert: " <- " },
            selection: { anchor: sel.from + 4 },
          });
          return true;
        },
      },
      {
        key: "Mod-Shift-m",
        run: (v) => {
          if (readOnly) return false;
          const sel = v.state.selection.main;
          v.dispatch({
            changes: { from: sel.from, to: sel.to, insert: " |> " },
            selection: { anchor: sel.from + 4 },
          });
          return true;
        },
      },
    ]);

    const registerViewHelpers = (view: EditorView) => {
      setEditorGetSelectionCallback(() => {
        const sel = view.state.selection.main;
        const line = view.state.doc.lineAt(sel.from).number;
        return {
          text: view.state.sliceDoc(sel.from, sel.to),
          from: sel.from,
          to: sel.to,
          line,
        };
      });
      setEditorReplaceSelectionCallback((replacement: string) => {
        if (readOnly) return;
        const sel = view.state.selection.main;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: replacement },
        });
        view.focus();
      });
      setEditorJumpToLineCallback((lineNum: number) => {
        const clamped = Math.max(1, Math.min(lineNum, view.state.doc.lines));
        const info = view.state.doc.line(clamped);
        view.dispatch({
          selection: { anchor: info.from },
          effects: EditorView.scrollIntoView(info.from, { y: "center" }),
        });
        view.focus();
      });
      setEditorGetWordUnderCursorCallback(() => {
        const sel = view.state.selection.main;
        if (sel.to > sel.from) {
          return view.state.sliceDoc(sel.from, sel.to).trim();
        }
        const wordRange = view.state.wordAt(sel.head);
        if (!wordRange) return "";
        return view.state.sliceDoc(wordRange.from, wordRange.to).trim();
      });
    };

    const clearViewHelpers = () => {
      setEditorGetSelectionCallback(null);
      setEditorReplaceSelectionCallback(null);
      setEditorJumpToLineCallback(null);
      setEditorGetWordUnderCursorCallback(null);
    };

    if (standalone || isGitHubWs) {
      let promptTimer: number | null = null;
      let writeTimer: number | null = null;
      let cancelled = false;
      let activeView: EditorView | null = null;

      const mountClientEditor = async () => {
        let initialDoc = "";
        try {
          const res = await api.readFile(activeWorkspace.id, activeFilePath);
          initialDoc = res.content;
        } catch {
          initialDoc = "";
        }
        if (cancelled) return;

        const state = EditorState.create({
          doc: initialDoc,
          extensions: [
            lineNumbers(),
            history(),
            rShortcutKeymap,
            keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
            langExt,
            autocompletion({ override: [completionSource] }),
            EditorState.readOnly.of(readOnly),
            EditorView.updateListener.of((update) => {
              if (update.docChanged) {
                const nextText = update.state.doc.toString();
                if (writeTimer !== null) window.clearTimeout(writeTimer);
                writeTimer = window.setTimeout(() => {
                  setDocContent(nextText);
                  void api.writeFile(activeWorkspace.id, {
                    path: activeFilePath,
                    content: nextText,
                  });
                }, 250);
                if (standalone) {
                  if (promptTimer !== null) window.clearTimeout(promptTimer);
                  promptTimer = window.setTimeout(() => {
                    useWorkspaceStore.getState().triggerDemoUpgradePrompt();
                  }, 1200);
                }
              }
            }),
          ],
        });

        const view = new EditorView({ state, parent: host });
        activeView = view;
        viewRef.current = view;
        setDocContent(initialDoc);
        setWsConnected(false);

        setEditorInsertCallback((snippet: string) => {
          if (readOnly) return;
          const sel = view.state.selection.main;
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: snippet },
          });
          view.focus();
        });

        setEditorReplaceCallback((content: string) => {
          if (readOnly) return;
          view.dispatch({
            changes: { from: 0, to: view.state.doc.length, insert: content },
          });
          setDocContent(content);
        });

        registerViewHelpers(view);
      };

      void mountClientEditor();

      return () => {
        cancelled = true;
        if (promptTimer !== null) window.clearTimeout(promptTimer);
        if (writeTimer !== null) {
          window.clearTimeout(writeTimer);
          if (activeView) {
            const latest = activeView.state.doc.toString();
            setDocContent(latest);
            void api.writeFile(activeWorkspace.id, {
              path: activeFilePath,
              content: latest,
            });
          }
        }
        setEditorInsertCallback(null);
        setEditorReplaceCallback(null);
        clearViewHelpers();
        if (activeView) {
          activeView.destroy();
        }
        viewRef.current = null;
      };
    }

    const ydoc = new Y.Doc();
    const yText = ydoc.getText("codemirror");
    const undoManager = new Y.UndoManager(yText);

    const configuredBase = getConfiguredServerUrl();
    const wsTarget = configuredBase
      ? configuredBase.replace(/^http/i, "ws")
      : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
    const wsUrl = `${wsTarget}/ws/collab/${activeWorkspace.id}/${encodeURIComponent(
      activeFilePath
    )}`;

    const provider = new HocuspocusProvider({
      url: wsUrl,
      name: `${activeWorkspace.id}/${activeFilePath}`,
      document: ydoc,
    });

    provider.setAwarenessField("user", {
      name: user.displayName,
      color: user.avatarColor,
    });

    provider.on("status", (evt: { status: string }) => {
      setWsConnected(evt.status === "connected");
    });

    const updatePeers = () => {
      const states = provider.awareness?.getStates();
      if (!states) return;
      const peers: Array<{ clientId: number; name: string; color: string }> = [];
      states.forEach((st, clientId) => {
        const u = st.user as { name?: string; color?: string } | undefined;
        if (u?.name) {
          peers.push({
            clientId,
            name: u.name,
            color: u.color ?? "#3584e4",
          });
        }
      });
      setCollabPeers(peers);
    };

    provider.awareness?.on("change", updatePeers);

    const state = EditorState.create({
      doc: yText.toString(),
      extensions: [
        lineNumbers(),
        rShortcutKeymap,
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
        langExt,
        autocompletion({ override: [completionSource] }),
        yCollab(yText, provider.awareness, { undoManager }),
        EditorState.readOnly.of(readOnly),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            setDocContent(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    setDocContent(view.state.doc.toString());

    setEditorInsertCallback((snippet: string) => {
      if (readOnly) return;
      const sel = view.state.selection.main;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: snippet },
      });
      view.focus();
    });

    setEditorReplaceCallback((content: string) => {
      if (readOnly) return;
      ydoc.transact(() => {
        yText.delete(0, yText.length);
        yText.insert(0, content);
      });
      setDocContent(content);
    });

    registerViewHelpers(view);

    return () => {
      setEditorInsertCallback(null);
      setEditorReplaceCallback(null);
      clearViewHelpers();
      setCollabPeers([]);
      setWsConnected(false);
      view.destroy();
      viewRef.current = null;
      provider.destroy();
      ydoc.destroy();
    };
  }, [
    activeWorkspace?.id,
    activeWorkspace?.role,
    activeFilePath,
    user?.id,
    setDocContent,
    setCollabPeers,
    setWsConnected,
    setEditorInsertCallback,
    setEditorReplaceCallback,
    setEditorGetSelectionCallback,
    setEditorReplaceSelectionCallback,
    setEditorJumpToLineCallback,
    setEditorGetWordUnderCursorCallback,
  ]);

  if (!activeFilePath) {
    return (
      <div
        className="flex h-full items-center justify-center text-xs"
        style={{ color: "var(--fg-muted)" }}
      >
        Select or create a file from the left tree to start authoring.
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full overflow-hidden" />;
}
