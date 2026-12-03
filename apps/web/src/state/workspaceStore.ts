// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { create } from "zustand";
import {
  fromFilename,
  type EnvVariable,
  type User,
  type WorkbenchMode,
} from "@imladris/shared";
import type { FileTreeItem, WorkspaceWithRole } from "../lib/api";
import {
  applyAppearanceToDom,
  loadAppearancePrefs,
  saveAppearancePrefs,
} from "../lib/themeEngine";

export interface ConsoleEntry {
  id: string;
  ts: number;
  kind: "stdout" | "stderr" | "info";
  text: string;
}

export interface CollabPeer {
  clientId: number;
  name: string;
  color: string;
}

export interface EditorSelectionInfo {
  text: string;
  from: number;
  to: number;
  line: number;
}

export type GridTopology = "quad4" | "quad6" | "coding";
export type MobilePane = "files" | "editor" | "console" | "preview" | "tools";
export type TopRightTab = "env" | "outline" | "citations" | "comments";
export type QualTab = "codebook" | "matrix" | "biostats" | "graph" | "audit";
export type ScientificStudioTab = "elbereth" | "yavanna" | "taniquetil" | "arekyer";
export type DataGridTarget =
  | { kind: "file"; path: string }
  | { kind: "var"; varName: string }
  | null;

const initialPrefs = loadAppearancePrefs();

interface WorkspaceState {
  user: User | null;
  workspaces: WorkspaceWithRole[];
  activeWorkspace: WorkspaceWithRole | null;
  files: FileTreeItem[];
  activeFilePath: string | null;
  docContent: string;
  workbenchMode: WorkbenchMode;
  gridTopology: GridTopology;
  mobilePane: MobilePane;
  theme: "light" | "dark";
  paletteId: string;
  accentColor: string;
  eyeFriendlySepia: boolean;
  editorFontSize: number;
  phiLock: boolean;
  consoleEntries: ConsoleEntry[];
  plots: string[];
  envVariables: EnvVariable[];
  activeRightTab: "preview" | "plots" | "ai";
  activeTopRightTab: TopRightTab;
  collabPeers: CollabPeer[];
  wsConnected: boolean;
  editorInsertCallback: ((snippet: string) => void) | null;
  editorReplaceCallback: ((content: string) => void) | null;
  editorGetSelectionCallback: (() => EditorSelectionInfo) | null;
  editorReplaceSelectionCallback: ((replacement: string) => void) | null;
  editorJumpToLineCallback: ((line: number) => void) | null;
  editorGetWordUnderCursorCallback: (() => string) | null;
  showShareModal: boolean;
  showPluginModal: boolean;
  showHistoryModal: boolean;
  showAdminModal: boolean;
  showClassroomModal: boolean;
  showSignModal: boolean;
  showResearchHubModal: boolean;
  showDemoUpgradeModal: boolean;
  demoPromptShownOnce: boolean;
  showPreferencesModal: boolean;
  showCommandPaletteModal: boolean;
  showShortcutsModal: boolean;
  showOnboardingTourModal: boolean;
  showQualModal: boolean;
  qualInitialTab: QualTab;
  showScientificModal: boolean;
  scientificInitialTab: ScientificStudioTab;
  showMathChemModal: boolean;
  showMermaidModal: boolean;
  showTemplatesModal: boolean;
  showHelpHubModal: boolean;
  showGitHubModal: boolean;
  helpSearchQuery: string;
  dataGridTarget: DataGridTarget;
  elrondDirectEditNonce: number;

  setUser: (user: User | null) => void;
  setWorkspaces: (workspaces: WorkspaceWithRole[]) => void;
  setActiveWorkspace: (ws: WorkspaceWithRole | null) => void;
  setFiles: (files: FileTreeItem[]) => void;
  selectFile: (relPath: string | null) => void;
  setDocContent: (content: string) => void;
  setWorkbenchMode: (mode: WorkbenchMode) => void;
  setGridTopology: (topology: GridTopology) => void;
  setMobilePane: (pane: MobilePane) => void;
  toggleTheme: () => void;
  setPaletteId: (paletteId: string) => void;
  setAccentColor: (accentColor: string) => void;
  setEyeFriendlySepia: (enabled: boolean) => void;
  setEditorFontSize: (size: number) => void;
  setPhiLock: (enabled: boolean) => void;
  applyStoredAppearance: () => void;
  appendConsole: (kind: ConsoleEntry["kind"], text: string) => void;
  clearConsole: () => void;
  addPlots: (newPlots: string[]) => void;
  setEnvVariables: (vars: EnvVariable[]) => void;
  setActiveRightTab: (tab: WorkspaceState["activeRightTab"]) => void;
  setActiveTopRightTab: (tab: TopRightTab) => void;
  setCollabPeers: (peers: CollabPeer[]) => void;
  setWsConnected: (connected: boolean) => void;
  setEditorInsertCallback: (cb: ((snippet: string) => void) | null) => void;
  insertIntoEditor: (snippet: string) => void;
  setEditorReplaceCallback: (cb: ((content: string) => void) | null) => void;
  replaceEditorContent: (content: string) => void;
  setEditorGetSelectionCallback: (cb: (() => EditorSelectionInfo) | null) => void;
  getEditorSelection: () => EditorSelectionInfo;
  setEditorReplaceSelectionCallback: (cb: ((replacement: string) => void) | null) => void;
  replaceEditorSelection: (replacement: string) => void;
  setEditorJumpToLineCallback: (cb: ((line: number) => void) | null) => void;
  jumpToEditorLine: (line: number) => void;
  setEditorGetWordUnderCursorCallback: (cb: (() => string) | null) => void;
  getWordUnderCursor: () => string;
  setShowShareModal: (open: boolean) => void;
  setShowPluginModal: (open: boolean) => void;
  setShowHistoryModal: (open: boolean) => void;
  setShowAdminModal: (open: boolean) => void;
  setShowClassroomModal: (open: boolean) => void;
  setShowSignModal: (open: boolean) => void;
  setShowGitHubModal: (open: boolean) => void;
  setShowResearchHubModal: (open: boolean) => void;
  setShowDemoUpgradeModal: (open: boolean) => void;
  triggerDemoUpgradePrompt: () => void;
  setShowPreferencesModal: (open: boolean) => void;
  setShowCommandPaletteModal: (open: boolean) => void;
  setShowShortcutsModal: (open: boolean) => void;
  setShowOnboardingTourModal: (open: boolean) => void;
  openQualModal: (tab?: QualTab) => void;
  setShowQualModal: (open: boolean) => void;
  openScientificModal: (tab?: ScientificStudioTab) => void;
  setShowScientificModal: (open: boolean) => void;
  setShowMathChemModal: (open: boolean) => void;
  setShowMermaidModal: (open: boolean) => void;
  setShowTemplatesModal: (open: boolean) => void;
  openHelpHub: (query?: string) => void;
  setShowHelpHubModal: (open: boolean) => void;
  setDataGridTarget: (target: DataGridTarget) => void;
  requestElrondDirectEdit: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  user: null,
  workspaces: [],
  activeWorkspace: null,
  files: [],
  activeFilePath: null,
  docContent: "",
  workbenchMode: "rstudio",
  gridTopology:
    typeof window !== "undefined" && window.innerWidth >= 1920 ? "quad6" : "quad4",
  mobilePane: "editor",
  theme: "light",
  paletteId: initialPrefs.paletteId,
  accentColor: initialPrefs.accentColor,
  eyeFriendlySepia: initialPrefs.eyeFriendlySepia,
  editorFontSize: initialPrefs.editorFontSize,
  phiLock: initialPrefs.phiLock,
  consoleEntries: [],
  plots: [],
  envVariables: [],
  activeRightTab: "preview",
  activeTopRightTab: "env",
  collabPeers: [],
  wsConnected: false,
  editorInsertCallback: null,
  editorReplaceCallback: null,
  editorGetSelectionCallback: null,
  editorReplaceSelectionCallback: null,
  editorJumpToLineCallback: null,
  editorGetWordUnderCursorCallback: null,
  showShareModal: false,
  showPluginModal: false,
  showHistoryModal: false,
  showAdminModal: false,
  showClassroomModal: false,
  showSignModal: false,
  showResearchHubModal: false,
  showDemoUpgradeModal: false,
  demoPromptShownOnce: false,
  showPreferencesModal: false,
  showCommandPaletteModal: false,
  showShortcutsModal: false,
  showOnboardingTourModal: false,
  showQualModal: false,
  qualInitialTab: "codebook",
  showScientificModal: false,
  scientificInitialTab: "elbereth",
  showMathChemModal: false,
  showMermaidModal: false,
  showTemplatesModal: false,
  showHelpHubModal: false,
  showGitHubModal: false,
  helpSearchQuery: "",
  dataGridTarget: null,
  elrondDirectEditNonce: 0,

  setUser: (user) => set({ user }),
  setWorkspaces: (workspaces) => set({ workspaces }),
  setActiveWorkspace: (activeWorkspace) =>
    set({
      activeWorkspace,
      activeFilePath: null,
      files: [],
      docContent: "",
      consoleEntries: [],
      plots: [],
      envVariables: [],
    }),
  setFiles: (files) => set({ files }),
  selectFile: (relPath) => {
    if (!relPath) {
      set({ activeFilePath: null, docContent: "" });
      return;
    }
    const profile = fromFilename(relPath);
    set({
      activeFilePath: relPath,
      workbenchMode: profile.workbenchMode,
      mobilePane: "editor",
    });
  },
  setDocContent: (docContent) => set({ docContent }),
  setWorkbenchMode: (workbenchMode) => set({ workbenchMode }),
  setGridTopology: (gridTopology) => set({ gridTopology }),
  setMobilePane: (mobilePane) => set({ mobilePane }),
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === "light" ? "dark" : "light";
      const nextPaletteId = "adwaita";
      const prefs = {
        paletteId: nextPaletteId,
        accentColor: s.accentColor,
        eyeFriendlySepia: s.eyeFriendlySepia,
        editorFontSize: s.editorFontSize,
        phiLock: s.phiLock,
      };
      saveAppearancePrefs(prefs);
      const effective = applyAppearanceToDom(prefs, next);
      return { theme: effective, paletteId: nextPaletteId };
    }),
  setPaletteId: (paletteId) =>
    set((s) => {
      const prefs = {
        paletteId,
        accentColor: s.accentColor,
        eyeFriendlySepia: s.eyeFriendlySepia,
        editorFontSize: s.editorFontSize,
        phiLock: s.phiLock,
      };
      saveAppearancePrefs(prefs);
      const effective = applyAppearanceToDom(prefs, s.theme);
      return { paletteId, theme: effective };
    }),
  setAccentColor: (accentColor) =>
    set((s) => {
      const prefs = {
        paletteId: s.paletteId,
        accentColor,
        eyeFriendlySepia: s.eyeFriendlySepia,
        editorFontSize: s.editorFontSize,
        phiLock: s.phiLock,
      };
      saveAppearancePrefs(prefs);
      const effective = applyAppearanceToDom(prefs, s.theme);
      return { accentColor, theme: effective };
    }),
  setEyeFriendlySepia: (eyeFriendlySepia) =>
    set((s) => {
      const prefs = {
        paletteId: s.paletteId,
        accentColor: s.accentColor,
        eyeFriendlySepia,
        editorFontSize: s.editorFontSize,
        phiLock: s.phiLock,
      };
      saveAppearancePrefs(prefs);
      applyAppearanceToDom(prefs, s.theme);
      return { eyeFriendlySepia };
    }),
  setEditorFontSize: (editorFontSize) =>
    set((s) => {
      const clamped = Math.max(10, Math.min(24, editorFontSize));
      const prefs = {
        paletteId: s.paletteId,
        accentColor: s.accentColor,
        eyeFriendlySepia: s.eyeFriendlySepia,
        editorFontSize: clamped,
        phiLock: s.phiLock,
      };
      saveAppearancePrefs(prefs);
      applyAppearanceToDom(prefs, s.theme);
      return { editorFontSize: clamped };
    }),
  setPhiLock: (phiLock) =>
    set((s) => {
      const prefs = {
        paletteId: s.paletteId,
        accentColor: s.accentColor,
        eyeFriendlySepia: s.eyeFriendlySepia,
        editorFontSize: s.editorFontSize,
        phiLock,
      };
      saveAppearancePrefs(prefs);
      return { phiLock };
    }),
  applyStoredAppearance: () => {
    const s = get();
    const effective = applyAppearanceToDom(
      {
        paletteId: s.paletteId,
        accentColor: s.accentColor,
        eyeFriendlySepia: s.eyeFriendlySepia,
        editorFontSize: s.editorFontSize,
        phiLock: s.phiLock,
      },
      s.theme
    );
    if (effective !== s.theme) set({ theme: effective });
  },
  appendConsole: (kind, text) =>
    set((s) => ({
      consoleEntries: [
        ...s.consoleEntries.slice(-200),
        { id: `${Date.now()}-${Math.random()}`, ts: Date.now(), kind, text },
      ],
    })),
  clearConsole: () => set({ consoleEntries: [] }),
  addPlots: (newPlots) =>
    set((s) => ({
      plots: [...s.plots.slice(-16), ...newPlots],
      activeRightTab: newPlots.length > 0 ? "plots" : s.activeRightTab,
    })),
  setEnvVariables: (envVariables) => set({ envVariables }),
  setActiveRightTab: (activeRightTab) => set({ activeRightTab }),
  setActiveTopRightTab: (activeTopRightTab) => set({ activeTopRightTab }),
  setCollabPeers: (collabPeers) => set({ collabPeers }),
  setWsConnected: (wsConnected) => set({ wsConnected }),
  setEditorInsertCallback: (editorInsertCallback) => set({ editorInsertCallback }),
  insertIntoEditor: (snippet) => {
    const cb = get().editorInsertCallback;
    if (cb) cb(snippet);
  },
  setEditorReplaceCallback: (editorReplaceCallback) => set({ editorReplaceCallback }),
  replaceEditorContent: (content) => {
    const cb = get().editorReplaceCallback;
    if (cb) cb(content);
  },
  setEditorGetSelectionCallback: (editorGetSelectionCallback) =>
    set({ editorGetSelectionCallback }),
  getEditorSelection: () => {
    const cb = get().editorGetSelectionCallback;
    return cb ? cb() : { text: "", from: 0, to: 0, line: 1 };
  },
  setEditorReplaceSelectionCallback: (editorReplaceSelectionCallback) =>
    set({ editorReplaceSelectionCallback }),
  replaceEditorSelection: (replacement) => {
    const cb = get().editorReplaceSelectionCallback;
    if (cb) cb(replacement);
    else get().insertIntoEditor(replacement);
  },
  setEditorJumpToLineCallback: (editorJumpToLineCallback) =>
    set({ editorJumpToLineCallback }),
  jumpToEditorLine: (line) => {
    const cb = get().editorJumpToLineCallback;
    if (cb) cb(line);
  },
  setEditorGetWordUnderCursorCallback: (editorGetWordUnderCursorCallback) =>
    set({ editorGetWordUnderCursorCallback }),
  getWordUnderCursor: () => {
    const cb = get().editorGetWordUnderCursorCallback;
    return cb ? cb() : "";
  },
  setShowShareModal: (showShareModal) => set({ showShareModal }),
  setShowPluginModal: (showPluginModal) => set({ showPluginModal }),
  setShowHistoryModal: (showHistoryModal) => set({ showHistoryModal }),
  setShowAdminModal: (showAdminModal) => set({ showAdminModal }),
  setShowClassroomModal: (showClassroomModal) => set({ showClassroomModal }),
  setShowSignModal: (showSignModal) => set({ showSignModal }),
  setShowGitHubModal: (showGitHubModal) => set({ showGitHubModal }),
  setShowResearchHubModal: (showResearchHubModal) => set({ showResearchHubModal }),
  setShowDemoUpgradeModal: (showDemoUpgradeModal) => set({ showDemoUpgradeModal }),
  triggerDemoUpgradePrompt: () => {
    if (!get().demoPromptShownOnce) {
      set({ demoPromptShownOnce: true, showDemoUpgradeModal: true });
    }
  },
  setShowPreferencesModal: (showPreferencesModal) => set({ showPreferencesModal }),
  setShowCommandPaletteModal: (showCommandPaletteModal) =>
    set({ showCommandPaletteModal }),
  setShowShortcutsModal: (showShortcutsModal) => set({ showShortcutsModal }),
  setShowOnboardingTourModal: (showOnboardingTourModal) =>
    set({ showOnboardingTourModal }),
  openQualModal: (tab = "codebook") =>
    set({ showQualModal: true, qualInitialTab: tab }),
  setShowQualModal: (showQualModal) => set({ showQualModal }),
  openScientificModal: (tab = "elbereth") =>
    set({ showScientificModal: true, scientificInitialTab: tab }),
  setShowScientificModal: (showScientificModal) => set({ showScientificModal }),
  setShowMathChemModal: (showMathChemModal) => set({ showMathChemModal }),
  setShowMermaidModal: (showMermaidModal) => set({ showMermaidModal }),
  setShowTemplatesModal: (showTemplatesModal) => set({ showTemplatesModal }),
  openHelpHub: (query = "") =>
    set({ showHelpHubModal: true, helpSearchQuery: query }),
  setShowHelpHubModal: (showHelpHubModal) => set({ showHelpHubModal }),
  setDataGridTarget: (dataGridTarget) => set({ dataGridTarget }),
  requestElrondDirectEdit: () =>
    set((s) => ({
      activeRightTab: "ai",
      mobilePane: "tools",
      elrondDirectEditNonce: s.elrondDirectEditNonce + 1,
    })),
}));
