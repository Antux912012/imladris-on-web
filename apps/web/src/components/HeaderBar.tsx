// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import type { ToolchainProfile } from "@imladris/shared";
import {
  Play,
  Share2,
  Moon,
  Sun,
  LogOut,
  Plus,
  Puzzle,
  Columns2,
  LayoutGrid,
  History,
  Shield,
  GraduationCap,
  FileSignature,
  Layers,
  Search,
  FlaskConical,
  Network,
  HelpCircle,
  SlidersHorizontal,
  FolderGit2,
  UploadCloud,
  RefreshCw,
} from "lucide-react";
import { parseChunks } from "@imladris/shared";
import { api, isClientOnlyMode } from "../lib/api";
import {
  githubStore,
  isGitHubMode,
  isGitHubWorkspaceId,
  subscribeGitHubStore,
} from "../lib/githubStore";
import { useWorkspaceStore } from "../state/workspaceStore";

interface Props {
  onCreateWorkspace: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function HeaderBar({ onCreateWorkspace, onLogout }: Props) {
  const {
    user,
    workspaces,
    activeWorkspace,
    setActiveWorkspace,
    activeFilePath,
    docContent,
    workbenchMode,
    setWorkbenchMode,
    gridTopology,
    setGridTopology,
    theme,
    toggleTheme,
    collabPeers,
    wsConnected,
    appendConsole,
    addPlots,
    setEnvVariables,
    setShowShareModal,
    setShowPluginModal,
    setShowHistoryModal,
    setShowAdminModal,
    setShowClassroomModal,
    setShowSignModal,
    setShowResearchHubModal,
    setShowDemoUpgradeModal,
    setShowCommandPaletteModal,
    openScientificModal,
    openQualModal,
    openHelpHub,
    setShowPreferencesModal,
    setShowGitHubModal,
    setFiles,
  } = useWorkspaceStore();

  const [toolchains, setToolchains] = useState<ToolchainProfile[]>([]);
  const [selectedToolchain, setSelectedToolchain] = useState<string>(
    activeWorkspace?.toolchainId ?? ""
  );
  const [dirtyCount, setDirtyCount] = useState(0);

  useEffect(() => {
    const syncDirty = () => {
      if (activeWorkspace && isGitHubWorkspaceId(activeWorkspace.id)) {
        setDirtyCount(githubStore.getDirtySummary(activeWorkspace.id).count);
      } else {
        setDirtyCount(0);
      }
    };
    syncDirty();
    return subscribeGitHubStore(syncDirty);
  }, [activeWorkspace?.id]);

  useEffect(() => {
    setSelectedToolchain(activeWorkspace?.toolchainId ?? "");
  }, [activeWorkspace?.id, activeWorkspace?.toolchainId]);

  useEffect(() => {
    if (isClientOnlyMode()) return;
    void api
      .listToolchains()
      .then((res) => setToolchains(res.toolchains))
      .catch(() => {});
  }, []);

  async function handleToolchainChange(tcId: string) {
    setSelectedToolchain(tcId);
    if (!activeWorkspace || !tcId) return;
    try {
      await api.pinWorkspaceToolchain(activeWorkspace.id, tcId);
      setActiveWorkspace({ ...activeWorkspace, toolchainId: tcId });
      appendConsole("info", `Switched workspace toolchain to ${tcId}.`);
    } catch (err) {
      appendConsole(
        "stderr",
        err instanceof Error ? err.message : "Failed to switch toolchain"
      );
    }
  }

  async function handleRunAllChunks() {
    if (!activeWorkspace) return;
    if (isClientOnlyMode()) {
      appendConsole(
        "info",
        "Browser Preview Mode: install Imladris Desktop or self-host Imladris on Web (Docker/Podman/K8s) for live R & Python execution."
      );
      setShowDemoUpgradeModal(true);
      return;
    }
    const chunks = parseChunks(docContent);
    if (chunks.length === 0) {
      appendConsole("info", "No executable chunks found in active document.");
      return;
    }
    for (const chunk of chunks) {
      if (
        chunk.language !== "python" &&
        chunk.language !== "r" &&
        chunk.language !== "bash"
      ) {
        continue;
      }
      appendConsole("info", `Running {${chunk.language}} chunk (${chunk.id})...`);
      try {
        const res = await api.execute(activeWorkspace.id, {
          engine: chunk.language,
          code: chunk.code,
          chunkId: chunk.id,
        });
        if (res.stdout) appendConsole("stdout", res.stdout);
        if (res.stderr) appendConsole("stderr", res.stderr);
        if (res.plots?.length) addPlots(res.plots);
        if (res.env) setEnvVariables(res.env);
      } catch (err) {
        appendConsole(
          "stderr",
          err instanceof Error ? err.message : "Execution failed"
        );
      }
    }
  }

  async function handleRefreshGitHub() {
    if (!activeWorkspace || !isGitHubWorkspaceId(activeWorkspace.id)) return;
    githubStore.refreshFromRemote(activeWorkspace.id);
    try {
      const res = await api.listFiles(activeWorkspace.id);
      setFiles(res.files);
      appendConsole("info", "Refreshed repository files from GitHub.");
    } catch (err) {
      appendConsole(
        "stderr",
        err instanceof Error ? err.message : "Failed to refresh from GitHub"
      );
    }
  }

  function cycleLayout() {
    if (workbenchMode === "focus") {
      setWorkbenchMode("rstudio");
      setGridTopology("quad4");
    } else if (gridTopology === "quad4") {
      setGridTopology("quad6");
    } else if (gridTopology === "quad6") {
      setGridTopology("coding");
    } else {
      setWorkbenchMode("focus");
    }
  }

  const layoutLabel =
    workbenchMode === "focus"
      ? "Focus"
      : gridTopology === "quad6"
        ? "6-Quad"
        : gridTopology === "coding"
          ? "Coding"
          : "4-Quad";

  return (
    <header
      className="no-scrollbar flex h-11 shrink-0 items-center justify-between gap-2 overflow-x-auto px-3"
      style={{
        backgroundColor: "var(--bg-header)",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <div className="flex shrink-0 items-center gap-2">
        <img
          src="./favicon.svg"
          alt="Imladris on Web"
          className="h-5 w-5 shrink-0"
        />
        <span className="text-sm font-semibold tracking-tight">Imladris</span>
        <span
          className="inline-flex items-center gap-1.5 text-xs"
          style={{ color: wsConnected ? "var(--success)" : "var(--fg-muted)" }}
          title={wsConnected ? "Connected to collaboration server" : "Offline"}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: wsConnected ? "var(--success)" : "var(--fg-muted)",
            }}
          />
          <span className="hidden sm:inline">
            {wsConnected ? "Connected" : "Offline"}
          </span>
        </span>

        <select
          aria-label="Active workspace"
          value={activeWorkspace?.id ?? ""}
          onChange={(e) => {
            const found = workspaces.find((w) => w.id === e.target.value) ?? null;
            setActiveWorkspace(found);
          }}
          className="ui-control h-7 max-w-[180px] rounded-md px-2 text-xs font-medium"
        >
          {workspaces.map((ws) => (
            <option key={ws.id} value={ws.id}>
              {ws.name} ({ws.role})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onCreateWorkspace}
          title="New Workspace"
          className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden md:inline">New</span>
        </button>

        {activeFilePath && (
          <span
            className="ml-1 hidden max-w-[200px] truncate font-mono text-xs lg:inline"
            style={{ color: "var(--fg-muted)" }}
          >
            {activeFilePath}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {collabPeers.length > 0 && (
          <div className="mr-1 hidden -space-x-1.5 sm:flex">
            {collabPeers.slice(0, 5).map((peer) => (
              <span
                key={peer.clientId}
                title={peer.name}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
                style={{
                  backgroundColor: peer.color,
                  boxShadow: "0 0 0 2px var(--bg-header)",
                }}
              >
                {peer.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowCommandPaletteModal(true)}
          title="Command Palette (Ctrl+K)"
          className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Commands</span>
          <kbd className="hidden font-mono text-[10px] opacity-65 xl:inline">Ctrl+K</kbd>
        </button>

        <button
          type="button"
          onClick={() => openScientificModal("elbereth")}
          title="Scientific Studios (Elbereth, Yavanna, Taniquetil, Arekyer)"
          className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
        >
          <FlaskConical className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span className="hidden lg:inline">Studios</span>
        </button>

        <button
          type="button"
          onClick={() => openQualModal("codebook")}
          title="Qualitative Analysis & Cytoscape Workbench"
          className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
        >
          <Network className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Qual</span>
        </button>

        <button
          type="button"
          onClick={handleRunAllChunks}
          className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-opacity hover:opacity-95"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          <Play className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Run All</span>
        </button>

        <button
          type="button"
          onClick={cycleLayout}
          title="Cycle Layout: Focus → 4-Quad → 6-Quad → Coding"
          className="ui-control hidden h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs md:inline-flex"
        >
          {workbenchMode === "focus" ? (
            <Columns2 className="h-3.5 w-3.5" />
          ) : (
            <LayoutGrid className="h-3.5 w-3.5" />
          )}
          <span>{layoutLabel}</span>
        </button>

        {isClientOnlyMode() && (
          <button
            type="button"
            onClick={() => setShowGitHubModal(true)}
            title="GitHub Account & Repository Workspace"
            className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium"
          >
            <FolderGit2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span className="hidden sm:inline">
              {isGitHubMode() ? "GitHub Repos" : "Connect GitHub"}
            </span>
          </button>
        )}

        {activeWorkspace && isGitHubWorkspaceId(activeWorkspace.id) && (
          <>
            <button
              type="button"
              onClick={() => void handleRefreshGitHub()}
              title="Refresh files from GitHub"
              aria-label="Refresh from GitHub"
              className="ui-control inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowGitHubModal(true)}
              title="Commit & Push changes to GitHub"
              className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-semibold"
              style={{
                backgroundColor: dirtyCount > 0 ? "var(--accent)" : "var(--bg-sidebar)",
                color: dirtyCount > 0 ? "var(--accent-fg)" : "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                Commit{dirtyCount > 0 ? ` (${dirtyCount})` : ""}
              </span>
            </button>
          </>
        )}

        {isClientOnlyMode() && (
          <button
            type="button"
            onClick={() => setShowDemoUpgradeModal(true)}
            className="inline-flex h-7 items-center whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-opacity hover:opacity-95"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Download / Self-Host
          </button>
        )}

        {!isClientOnlyMode() && toolchains.length > 0 && activeWorkspace && (
          <select
            aria-label="Workspace Toolchain"
            value={selectedToolchain || (toolchains.find((t) => t.isDefault)?.id ?? "")}
            onChange={(e) => void handleToolchainChange(e.target.value)}
            title="Select Containerized Toolchain"
            className="ui-control hidden h-7 max-w-[155px] rounded-md px-2 text-xs xl:block"
          >
            {toolchains.map((tc) => (
              <option key={tc.id} value={tc.id}>
                {tc.language.toUpperCase()}: {tc.name.split("+")[0]?.trim()}
              </option>
            ))}
          </select>
        )}

        {!isClientOnlyMode() && (
          <button
            type="button"
            onClick={() => setShowClassroomModal(true)}
            title="Classroom & Lab Assignments"
            className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Classroom</span>
          </button>
        )}

        {!isClientOnlyMode() && activeWorkspace && (
          <button
            type="button"
            onClick={() => setShowSignModal(true)}
            title="21 CFR Part 11 Electronic Signature"
            className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
          >
            <FileSignature className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Sign</span>
          </button>
        )}

        {!isClientOnlyMode() && activeWorkspace && (
          <button
            type="button"
            onClick={() => setShowResearchHubModal(true)}
            title="Research Hub (Peer Review, Git/Zenodo, Templates, Departments, HPC)"
            className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Hub</span>
          </button>
        )}

        {!isClientOnlyMode() && user?.systemRole === "ADMIN" && (
          <button
            type="button"
            onClick={() => setShowAdminModal(true)}
            title="Admin Panel Center"
            className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium"
          >
            <Shield className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span className="hidden md:inline">Admin</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowHistoryModal(true)}
          title="Revision History"
          className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
        >
          <History className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">History</span>
        </button>

        <button
          type="button"
          onClick={() => setShowShareModal(true)}
          title="Share Workspace"
          className="ui-control inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Share</span>
        </button>

        <span className="ui-toolbar-divider hidden sm:inline-block" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setShowPluginModal(true)}
          title="Plugins"
          aria-label="Plugins"
          className="ui-control inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
        >
          <Puzzle className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => openHelpHub("")}
          title="Help & Documentation Hub (F1)"
          aria-label="Help Hub"
          className="ui-control inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setShowPreferencesModal(true)}
          title="Preferences & 18 Color Palettes (Ctrl+,)"
          aria-label="Preferences"
          className="ui-control inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          title="Toggle Theme"
          aria-label="Toggle Theme"
          className="ui-control inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
        >
          {theme === "light" ? (
            <Moon className="h-3.5 w-3.5" />
          ) : (
            <Sun className="h-3.5 w-3.5" />
          )}
        </button>

        <span
          className="hidden text-xs xl:inline"
          style={{ color: "var(--fg-muted)" }}
        >
          {user?.displayName}
        </span>

        <button
          type="button"
          onClick={onLogout}
          title="Sign Out"
          aria-label="Sign Out"
          className="ui-control inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
