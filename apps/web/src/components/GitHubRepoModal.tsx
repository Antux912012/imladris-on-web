// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  Lock,
  Plus,
  RefreshCw,
  UploadCloud,
  X,
} from "lucide-react";
import { api, setBrowserStandaloneMode } from "../lib/api";
import {
  getEnvGitHubClientId,
  githubStore,
  isGitHubWorkspaceId,
  parseGitHubWorkspaceId,
  type DeviceFlowStart,
  type GitHubRepoSummary,
} from "../lib/githubStore";
import { useWorkspaceStore } from "../state/workspaceStore";

interface Props {
  onWorkspaceChanged: () => Promise<void>;
}

export function GitHubRepoModal({ onWorkspaceChanged }: Props) {
  const {
    showGitHubModal,
    setShowGitHubModal,
    activeWorkspace,
    setActiveWorkspace,
    setUser,
    setFiles,
    appendConsole,
  } = useWorkspaceStore();

  const [session, setSession] = useState(() => githubStore.getSession());
  const [tokenInput, setTokenInput] = useState("");
  const [clientIdInput, setClientIdInput] = useState(getEnvGitHubClientId);
  const [showOAuthBox, setShowOAuthBox] = useState(false);
  const [deviceFlow, setDeviceFlow] = useState<DeviceFlowStart | null>(null);

  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [repoSearch, setRepoSearch] = useState("");
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepoSummary | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [selectedBranch, setSelectedBranch] = useState("");

  const [newRepoName, setNewRepoName] = useState("");
  const [newRepoPrivate, setNewRepoPrivate] = useState(false);
  const [showCreateRepo, setShowCreateRepo] = useState(false);

  const [commitMessage, setCommitMessage] = useState("Update manuscript from Imladris on Web");
  const [commitResult, setCommitResult] = useState<{ sha: string; url: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeGh = activeWorkspace ? parseGitHubWorkspaceId(activeWorkspace.id) : null;
  const dirty = activeWorkspace
    ? githubStore.getDirtySummary(activeWorkspace.id)
    : { count: 0, paths: [] };

  useEffect(() => {
    if (!showGitHubModal) return;
    setSession(githubStore.getSession());
    setError(null);
    setCommitResult(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowGitHubModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showGitHubModal, setShowGitHubModal]);

  useEffect(() => {
    if (!showGitHubModal || !session) return;
    void loadRepos();
  }, [showGitHubModal, session?.profile.login]);

  async function loadRepos() {
    setBusy(true);
    setError(null);
    try {
      const list = await githubStore.listRepos();
      setRepos(list);
      if (activeGh) {
        const match = list.find(
          (r) => r.owner === activeGh.owner && r.name === activeGh.repo
        );
        if (match) {
          setSelectedRepo(match);
          setSelectedBranch(match.defaultBranch);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load GitHub repositories");
    } finally {
      setBusy(false);
    }
  }

  async function handleSelectRepo(repo: GitHubRepoSummary) {
    setSelectedRepo(repo);
    setSelectedBranch(repo.defaultBranch);
    try {
      const br = await githubStore.listBranches(repo.owner, repo.name);
      setBranches(br.length > 0 ? br : [repo.defaultBranch]);
    } catch {
      setBranches([repo.defaultBranch]);
    }
  }

  async function handleOpenSelectedRepo() {
    if (!selectedRepo) return;
    setBusy(true);
    setError(null);
    try {
      githubStore.pinRepo(selectedRepo, selectedBranch || selectedRepo.defaultBranch);
      await onWorkspaceChanged();
      const targetId = `gh:${selectedRepo.owner}/${selectedRepo.name}`;
      const ws = useWorkspaceStore
        .getState()
        .workspaces.find((w) => w.id === targetId);
      if (ws) {
        setActiveWorkspace(ws);
      }
      appendConsole(
        "info",
        `Opened GitHub repository ${selectedRepo.fullName} (${selectedBranch || selectedRepo.defaultBranch}).`
      );
      setShowGitHubModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open repository");
    } finally {
      setBusy(false);
    }
  }

  async function handlePatSignIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await githubStore.signInWithToken(tokenInput, "pat");
      setBrowserStandaloneMode(false);
      setSession(githubStore.getSession());
      setUser(res.user);
      setTokenInput("");
      await onWorkspaceChanged();
      appendConsole("info", `Signed in to GitHub as @${res.profile.login}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "GitHub sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleStartDeviceFlow() {
    setBusy(true);
    setError(null);
    try {
      const flow = await githubStore.startDeviceFlow(clientIdInput);
      setDeviceFlow(flow);
      let intervalMs = Math.max(flow.interval, 5) * 1000;
      const deadline = Date.now() + flow.expiresIn * 1000;

      const poll = async () => {
        if (Date.now() > deadline) {
          setDeviceFlow(null);
          setError("Device authorization expired. Please try again.");
          return;
        }
        try {
          const res = await githubStore.pollDeviceFlowOnce(clientIdInput, flow.deviceCode);
          if (res.status === "authorized" && res.token) {
            const signed = await githubStore.signInWithToken(res.token, "oauth_device");
            setBrowserStandaloneMode(false);
            setDeviceFlow(null);
            setSession(githubStore.getSession());
            setUser(signed.user);
            await onWorkspaceChanged();
            appendConsole("info", `Signed in to GitHub as @${signed.profile.login}.`);
            return;
          }
          if (res.status === "slow_down") intervalMs += 5000;
          window.setTimeout(() => void poll(), intervalMs);
        } catch (err) {
          setDeviceFlow(null);
          setError(err instanceof Error ? err.message : "OAuth Device Flow failed");
        }
      };

      window.setTimeout(() => void poll(), intervalMs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start Device Flow");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRepo(e: FormEvent) {
    e.preventDefault();
    if (!newRepoName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await githubStore.createRepo(newRepoName, undefined, newRepoPrivate);
      setNewRepoName("");
      setShowCreateRepo(false);
      await loadRepos();
      await onWorkspaceChanged();
      const ws = useWorkspaceStore
        .getState()
        .workspaces.find((w) => w.id === `gh:${created.fullName}`);
      if (ws) setActiveWorkspace(ws);
      appendConsole("info", `Created GitHub repository ${created.fullName}.`);
      setShowGitHubModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create repository");
    } finally {
      setBusy(false);
    }
  }

  async function handleCommitAndPush(e: FormEvent) {
    e.preventDefault();
    if (!activeWorkspace || !isGitHubWorkspaceId(activeWorkspace.id)) return;
    setBusy(true);
    setError(null);
    setCommitResult(null);
    try {
      const res = await githubStore.commitAndPush(activeWorkspace.id, commitMessage);
      setCommitResult({ sha: res.commitSha, url: res.commitUrl });
      const refreshed = await api.listFiles(activeWorkspace.id);
      setFiles(refreshed.files);
      appendConsole(
        "info",
        `Committed & pushed ${res.filesCommitted} file(s) to GitHub (${res.commitSha.slice(0, 7)}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Commit & Push failed");
    } finally {
      setBusy(false);
    }
  }

  function handleSignOutGitHub() {
    githubStore.signOut();
    setSession(null);
    setRepos([]);
    setSelectedRepo(null);
    void onWorkspaceChanged();
  }

  const filteredRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [repos, repoSearch]);

  if (!showGitHubModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      style={{ backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowGitHubModal(false);
      }}
    >
      <div
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl p-6 shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          color: "var(--fg-primary)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FolderGit2 className="h-5 w-5" style={{ color: "var(--accent)" }} />
            <div>
              <h2 id="github-modal-title" className="text-base font-bold">
                GitHub Account &amp; Repository Workspace
              </h2>
              <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
                Sign in with GitHub to open your fork or any repository and commit directly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGitHubModal(false)}
            aria-label="Close dialog"
            className="ui-hover rounded-lg p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            className="mt-3 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: "rgba(192, 28, 40, 0.12)",
              color: "var(--danger)",
            }}
          >
            {error}
          </div>
        )}

        {!session ? (
          <div className="mt-4 space-y-4">
            <form onSubmit={handlePatSignIn} className="space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="gh-pat-input" className="text-xs font-semibold">
                  GitHub Personal Access Token (PAT)
                </label>
                <a
                  href="https://github.com/settings/tokens/new?scopes=repo,read:user&description=Imladris+on+Web"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium underline"
                  style={{ color: "var(--accent)" }}
                >
                  Create token on GitHub <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <input
                id="gh-pat-input"
                type="password"
                autoComplete="off"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="ghp_... or github_pat_..."
                className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
              <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                Stored only in your browser&apos;s sessionStorage and sent directly to{" "}
                <code>api.github.com</code>. Needs <code>repo</code> &amp; <code>read:user</code>{" "}
                (or fine-grained Contents: Read &amp; Write).
              </p>
              <button
                type="submit"
                disabled={busy || !tokenInput.trim()}
                className="w-full rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {busy ? "Verifying with GitHub..." : "Sign in with GitHub Token"}
              </button>
            </form>

            <div
              className="border-t pt-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => setShowOAuthBox((v) => !v)}
                className="text-xs font-medium underline"
                style={{ color: "var(--fg-muted)" }}
              >
                {showOAuthBox ? "Hide" : "Use"} GitHub OAuth Client ID (Device Flow)
              </button>

              {showOAuthBox && (
                <div className="mt-2 space-y-2">
                  <input
                    type="text"
                    value={clientIdInput}
                    onChange={(e) => setClientIdInput(e.target.value)}
                    placeholder="GitHub OAuth App Client ID (VITE_GITHUB_CLIENT_ID)"
                    className="w-full rounded-lg px-3 py-1.5 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  />
                  {deviceFlow ? (
                    <div
                      className="rounded-lg p-3 text-xs"
                      style={{
                        backgroundColor: "var(--bg-window)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      <div>
                        Enter code{" "}
                        <strong className="font-mono text-sm">{deviceFlow.userCode}</strong>{" "}
                        at{" "}
                        <a
                          href={deviceFlow.verificationUri}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                          style={{ color: "var(--accent)" }}
                        >
                          {deviceFlow.verificationUri}
                        </a>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !clientIdInput.trim()}
                      onClick={() => void handleStartDeviceFlow()}
                      className="ui-control rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                    >
                      Start GitHub Device Authorization
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div
              className="flex items-center justify-between rounded-lg p-3"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-3">
                {session.profile.avatarUrl && (
                  <img
                    src={session.profile.avatarUrl}
                    alt={session.profile.login}
                    className="h-9 w-9 rounded-full"
                  />
                )}
                <div>
                  <div className="text-sm font-semibold">{session.profile.name}</div>
                  <a
                    href={session.profile.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs underline"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    @{session.profile.login}
                  </a>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOutGitHub}
                className="ui-control rounded-lg px-3 py-1.5 text-xs font-medium"
              >
                Disconnect GitHub
              </button>
            </div>

            {activeWorkspace && isGitHubWorkspaceId(activeWorkspace.id) && dirty.count > 0 && (
              <form
                onSubmit={handleCommitAndPush}
                className="space-y-2 rounded-lg p-3"
                style={{
                  backgroundColor: "rgba(53, 132, 228, 0.08)",
                  border: "1px solid var(--accent)",
                }}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <GitCommitHorizontal className="h-4 w-4" style={{ color: "var(--accent)" }} />
                    Uncommitted Changes ({dirty.count})
                  </span>
                  <span style={{ color: "var(--fg-muted)" }}>
                    {activeGh?.owner}/{activeGh?.repo}
                  </span>
                </div>
                <div className="max-h-20 overflow-y-auto font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  {dirty.paths.join(", ")}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    placeholder="Commit message..."
                    className="flex-1 rounded-lg px-3 py-1.5 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    Commit &amp; Push
                  </button>
                </div>
              </form>
            )}

            {commitResult && (
              <div
                className="flex items-center justify-between rounded-lg px-3 py-2 text-xs"
                style={{
                  backgroundColor: "rgba(38, 162, 105, 0.12)",
                  color: "var(--success)",
                }}
              >
                <span>Pushed commit {commitResult.sha.slice(0, 7)}</span>
                <a
                  href={commitResult.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  View on GitHub <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="search"
                  value={repoSearch}
                  onChange={(e) => setRepoSearch(e.target.value)}
                  placeholder="Filter your repositories & forks..."
                  className="flex-1 rounded-lg px-3 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => void loadRepos()}
                  title="Refresh repositories"
                  className="ui-control rounded-lg p-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateRepo((v) => !v)}
                  className="ui-control flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Repo
                </button>
              </div>

              {showCreateRepo && (
                <form
                  onSubmit={handleCreateRepo}
                  className="flex flex-wrap items-center gap-2 rounded-lg p-2.5"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <input
                    type="text"
                    required
                    value={newRepoName}
                    onChange={(e) => setNewRepoName(e.target.value)}
                    placeholder="my-research-paper"
                    className="flex-1 rounded-md px-2.5 py-1 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  />
                  <label className="flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={newRepoPrivate}
                      onChange={(e) => setNewRepoPrivate(e.target.checked)}
                    />
                    Private
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-md px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Create
                  </button>
                </form>
              )}

              <div
                className="max-h-56 divide-y overflow-y-auto rounded-lg"
                style={{
                  border: "1px solid var(--border-subtle)",
                  backgroundColor: "var(--bg-window)",
                }}
              >
                {filteredRepos.length === 0 ? (
                  <div className="p-4 text-center text-xs" style={{ color: "var(--fg-muted)" }}>
                    {busy ? "Loading repositories..." : "No matching repositories found."}
                  </div>
                ) : (
                  filteredRepos.map((repo) => {
                    const isSelected = selectedRepo?.id === repo.id;
                    return (
                      <button
                        key={repo.id}
                        type="button"
                        onClick={() => void handleSelectRepo(repo)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors"
                        style={{
                          backgroundColor: isSelected
                            ? "rgba(53, 132, 228, 0.14)"
                            : "transparent",
                        }}
                      >
                        <div className="min-w-0 flex-1 pr-2">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="truncate">{repo.fullName}</span>
                            {repo.isFork && (
                              <span title="Fork">
                                <GitFork className="h-3 w-3 opacity-70" />
                              </span>
                            )}
                            {repo.isPrivate && (
                              <span title="Private">
                                <Lock className="h-3 w-3 opacity-70" />
                              </span>
                            )}
                          </div>
                          {repo.description && (
                            <div
                              className="truncate text-[11px]"
                              style={{ color: "var(--fg-muted)" }}
                            >
                              {repo.description}
                            </div>
                          )}
                        </div>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px]"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--fg-muted)",
                          }}
                        >
                          {repo.defaultBranch}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {selectedRepo && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 text-xs">
                    <GitBranch className="h-3.5 w-3.5" style={{ color: "var(--fg-muted)" }} />
                    <select
                      aria-label="Branch"
                      value={selectedBranch}
                      onChange={(e) => setSelectedBranch(e.target.value)}
                      className="ui-control rounded-md px-2 py-1 text-xs"
                    >
                      {(branches.length > 0 ? branches : [selectedRepo.defaultBranch]).map(
                        (b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleOpenSelectedRepo()}
                    className="rounded-lg px-4 py-1.5 text-xs font-semibold disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Open Repository Workspace
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
