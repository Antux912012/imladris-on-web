// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import type { DocumentSnapshotMeta, User } from "@imladris/shared";
import type { FileTreeItem, WorkspaceWithRole } from "./api";

const GH_SESSION_KEY = "imladris_github_session_v1";
const GH_PINNED_REPOS_KEY = "imladris_github_pinned_repos_v1";
const GH_DRAFTS_KEY = "imladris_github_drafts_v1";

export interface GitHubUserProfile {
  login: string;
  name: string;
  email: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubSession {
  token: string;
  authMethod: "pat" | "oauth_device";
  profile: GitHubUserProfile;
  signedInAt: string;
}

export interface GitHubRepoSummary {
  id: number;
  fullName: string;
  name: string;
  owner: string;
  defaultBranch: string;
  isPrivate: boolean;
  isFork: boolean;
  htmlUrl: string;
  description: string;
  canPush: boolean;
}

export interface PinnedGitHubRepo {
  owner: string;
  repo: string;
  branch: string;
  defaultBranch: string;
  canPush: boolean;
  isPrivate: boolean;
  htmlUrl: string;
}

export interface DeviceFlowStart {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

interface RepoDraftState {
  modified: Record<string, string>;
  deleted: string[];
  dirs: string[];
}

const remoteTreeCache = new Map<string, FileTreeItem[]>();
const remoteContentCache = new Map<string, string>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const fn of listeners) fn();
}

export function subscribeGitHubStore(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getEnvGitHubClientId(): string {
  const raw = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_GITHUB_CLIENT_ID;
  return raw?.trim() ?? "";
}

export function getEnvDefaultApiUrl(): string {
  const raw = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_API_URL;
  return raw?.trim().replace(/\/+$/, "") ?? "";
}

export function isGitHubWorkspaceId(workspaceId: string): boolean {
  return workspaceId.startsWith("gh:");
}

export function parseGitHubWorkspaceId(
  workspaceId: string
): { owner: string; repo: string } | null {
  if (!workspaceId.startsWith("gh:")) return null;
  const rest = workspaceId.slice(3);
  const slash = rest.indexOf("/");
  if (slash <= 0 || slash === rest.length - 1) return null;
  return {
    owner: rest.slice(0, slash),
    repo: rest.slice(slash + 1),
  };
}

export function loadGitHubSession(): GitHubSession | null {
  try {
    const raw = sessionStorage.getItem(GH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GitHubSession;
    return parsed?.token && parsed?.profile?.login ? parsed : null;
  } catch {
    return null;
  }
}

export function isGitHubMode(): boolean {
  return loadGitHubSession() !== null;
}

function saveGitHubSession(session: GitHubSession | null): void {
  try {
    if (session) sessionStorage.setItem(GH_SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(GH_SESSION_KEY);
    localStorage.removeItem(GH_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
  notifyListeners();
}

function loadPinnedRepos(): PinnedGitHubRepo[] {
  try {
    const raw = localStorage.getItem(GH_PINNED_REPOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PinnedGitHubRepo[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePinnedRepos(repos: PinnedGitHubRepo[]): void {
  try {
    localStorage.setItem(GH_PINNED_REPOS_KEY, JSON.stringify(repos));
  } catch {
    // ignore
  }
  notifyListeners();
}

function loadAllDrafts(): Record<string, RepoDraftState> {
  try {
    const raw = localStorage.getItem(GH_DRAFTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, RepoDraftState>;
  } catch {
    return {};
  }
}

function saveAllDrafts(drafts: Record<string, RepoDraftState>): void {
  try {
    localStorage.setItem(GH_DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // ignore
  }
  notifyListeners();
}

function draftKey(owner: string, repo: string, branch: string): string {
  return `${owner}/${repo}@${branch}`;
}

function getRepoDraft(owner: string, repo: string, branch: string): RepoDraftState {
  const all = loadAllDrafts();
  return all[draftKey(owner, repo, branch)] ?? { modified: {}, deleted: [], dirs: [] };
}

function setRepoDraft(
  owner: string,
  repo: string,
  branch: string,
  next: RepoDraftState
): void {
  const all = loadAllDrafts();
  const key = draftKey(owner, repo, branch);
  if (
    Object.keys(next.modified).length === 0 &&
    next.deleted.length === 0 &&
    next.dirs.length === 0
  ) {
    delete all[key];
  } else {
    all[key] = next;
  }
  saveAllDrafts(all);
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

async function ghFetch<T>(path: string, init?: RequestInit, tokenOverride?: string): Promise<T> {
  const token = tokenOverride ?? loadGitHubSession()?.token;
  if (!token) {
    throw new Error("Not signed in to GitHub.");
  }
  const resp = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!resp.ok) {
    let msg = `GitHub API HTTP ${resp.status}`;
    try {
      const err = (await resp.json()) as { message?: string };
      if (err?.message) msg = err.message;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  if (resp.status === 204) return {} as T;
  return (await resp.json()) as T;
}

export function sessionToImladrisUser(session: GitHubSession): User {
  return {
    id: `github:${session.profile.login}`,
    email: session.profile.email || `${session.profile.login}@users.noreply.github.com`,
    displayName: session.profile.name || session.profile.login,
    avatarColor: "#24292f",
    createdAt: session.signedInAt,
  };
}

function pinnedRepoToWorkspace(
  pinned: PinnedGitHubRepo,
  userId: string
): WorkspaceWithRole {
  return {
    id: `gh:${pinned.owner}/${pinned.repo}`,
    slug: `${pinned.owner}/${pinned.repo}`,
    name: `${pinned.repo} (${pinned.branch})`,
    kernelMode: "SHARED",
    ownerId: userId,
    createdAt: new Date().toISOString(),
    role: pinned.canPush ? "OWNER" : "VIEWER",
  };
}

function getRepoBranch(owner: string, repo: string): string {
  const pinned = loadPinnedRepos().find(
    (r) => r.owner === owner && r.repo === repo
  );
  return pinned?.branch ?? pinned?.defaultBranch ?? "main";
}

function encodeGitHubPath(relPath: string): string {
  return relPath
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

export const githubStore = {
  getSession: loadGitHubSession,

  getUser: (): User | null => {
    const s = loadGitHubSession();
    return s ? sessionToImladrisUser(s) : null;
  },

  signInWithToken: async (
    rawToken: string,
    authMethod: "pat" | "oauth_device" = "pat"
  ): Promise<{ user: User; profile: GitHubUserProfile }> => {
    const token = rawToken.trim();
    if (!token) throw new Error("Please enter a GitHub token.");

    const ghUser = await ghFetch<{
      login: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string;
      html_url?: string;
    }>("/user", undefined, token);

    const profile: GitHubUserProfile = {
      login: ghUser.login,
      name: ghUser.name?.trim() || ghUser.login,
      email: ghUser.email?.trim() || `${ghUser.login}@users.noreply.github.com`,
      avatarUrl: ghUser.avatar_url ?? "",
      htmlUrl: ghUser.html_url ?? `https://github.com/${ghUser.login}`,
    };

    const session: GitHubSession = {
      token,
      authMethod,
      profile,
      signedInAt: new Date().toISOString(),
    };
    saveGitHubSession(session);

    // Auto-select user's imladris-on-web fork or most recently updated repo if none pinned yet
    if (loadPinnedRepos().length === 0) {
      try {
        const repos = await githubStore.listRepos();
        const preferred =
          repos.find((r) => r.name.toLowerCase() === "imladris-on-web" && r.canPush) ??
          repos.find((r) => r.canPush) ??
          repos[0];
        if (preferred) {
          githubStore.pinRepo(preferred, preferred.defaultBranch);
        }
      } catch {
        // Non-fatal: user can pick a repo manually
      }
    }

    return { user: sessionToImladrisUser(session), profile };
  },

  startDeviceFlow: async (clientId: string): Promise<DeviceFlowStart> => {
    const cleanId = clientId.trim();
    if (!cleanId) throw new Error("GitHub OAuth Client ID is required.");
    let resp: Response;
    try {
      resp = await fetch("https://github.com/login/device/code", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: cleanId,
          scope: "repo read:user",
        }),
      });
    } catch {
      throw new Error(
        "Browser CORS blocked direct request to github.com/login/device/code. Use a Personal Access Token (PAT) below or connect a self-hosted Imladris server."
      );
    }
    if (!resp.ok) {
      throw new Error(`GitHub Device Flow failed (HTTP ${resp.status})`);
    }
    const data = (await resp.json()) as {
      device_code?: string;
      user_code?: string;
      verification_uri?: string;
      expires_in?: number;
      interval?: number;
      error?: string;
      error_description?: string;
    };
    if (data.error || !data.device_code || !data.user_code) {
      throw new Error(data.error_description ?? data.error ?? "Failed to start Device Flow");
    }
    return {
      deviceCode: data.device_code,
      userCode: data.user_code,
      verificationUri: data.verification_uri ?? "https://github.com/login/device",
      expiresIn: data.expires_in ?? 900,
      interval: data.interval ?? 5,
    };
  },

  pollDeviceFlowOnce: async (
    clientId: string,
    deviceCode: string
  ): Promise<{ status: "pending" | "slow_down" | "authorized"; token?: string }> => {
    let resp: Response;
    try {
      resp = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: clientId.trim(),
          device_code: deviceCode,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        }),
      });
    } catch {
      throw new Error(
        "Browser CORS blocked GitHub OAuth polling. Sign in with a Personal Access Token instead."
      );
    }
    const data = (await resp.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (data.access_token) {
      return { status: "authorized", token: data.access_token };
    }
    if (data.error === "authorization_pending") return { status: "pending" };
    if (data.error === "slow_down") return { status: "slow_down" };
    throw new Error(data.error_description ?? data.error ?? "Device authorization failed");
  },

  signOut: (): void => {
    saveGitHubSession(null);
    remoteTreeCache.clear();
    remoteContentCache.clear();
  },

  listRepos: async (): Promise<GitHubRepoSummary[]> => {
    const raw = await ghFetch<
      Array<{
        id: number;
        full_name: string;
        name: string;
        owner: { login: string };
        default_branch: string;
        private: boolean;
        fork: boolean;
        html_url: string;
        description: string | null;
        permissions?: { push?: boolean; admin?: boolean; maintain?: boolean };
      }>
    >("/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member");

    return raw.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      name: r.name,
      owner: r.owner.login,
      defaultBranch: r.default_branch || "main",
      isPrivate: r.private,
      isFork: r.fork,
      htmlUrl: r.html_url,
      description: r.description ?? "",
      canPush: Boolean(r.permissions?.push || r.permissions?.admin || r.permissions?.maintain),
    }));
  },

  listBranches: async (owner: string, repo: string): Promise<string[]> => {
    const raw = await ghFetch<Array<{ name: string }>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`
    );
    return raw.map((b) => b.name);
  },

  createRepo: async (
    name: string,
    description = "Scientific manuscript & analysis workspace created in Imladris on Web",
    isPrivate = false
  ): Promise<GitHubRepoSummary> => {
    const r = await ghFetch<{
      id: number;
      full_name: string;
      name: string;
      owner: { login: string };
      default_branch: string;
      private: boolean;
      fork: boolean;
      html_url: string;
      description: string | null;
    }>("/user/repos", {
      method: "POST",
      body: JSON.stringify({
        name: name.trim(),
        description,
        private: isPrivate,
        auto_init: true,
      }),
    });

    const summary: GitHubRepoSummary = {
      id: r.id,
      fullName: r.full_name,
      name: r.name,
      owner: r.owner.login,
      defaultBranch: r.default_branch || "main",
      isPrivate: r.private,
      isFork: r.fork,
      htmlUrl: r.html_url,
      description: r.description ?? "",
      canPush: true,
    };
    githubStore.pinRepo(summary, summary.defaultBranch);
    return summary;
  },

  getPinnedRepos: loadPinnedRepos,

  pinRepo: (repo: GitHubRepoSummary, branch?: string): PinnedGitHubRepo => {
    const entry: PinnedGitHubRepo = {
      owner: repo.owner,
      repo: repo.name,
      branch: branch || repo.defaultBranch || "main",
      defaultBranch: repo.defaultBranch || "main",
      canPush: repo.canPush,
      isPrivate: repo.isPrivate,
      htmlUrl: repo.htmlUrl,
    };
    const existing = loadPinnedRepos().filter(
      (r) => !(r.owner === entry.owner && r.repo === entry.repo)
    );
    savePinnedRepos([entry, ...existing]);
    return entry;
  },

  unpinRepo: (owner: string, repo: string): void => {
    savePinnedRepos(
      loadPinnedRepos().filter((r) => !(r.owner === owner && r.repo === repo))
    );
  },

  listWorkspaces: (): WorkspaceWithRole[] => {
    const session = loadGitHubSession();
    if (!session) return [];
    const userId = `github:${session.profile.login}`;
    return loadPinnedRepos().map((p) => pinnedRepoToWorkspace(p, userId));
  },

  listFiles: async (workspaceId: string): Promise<FileTreeItem[]> => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) return [];
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const cacheKey = draftKey(parsed.owner, parsed.repo, branch);

    let remoteItems = remoteTreeCache.get(cacheKey);
    if (!remoteItems) {
      const refResp = await ghFetch<{
        tree: Array<{ path: string; type: "blob" | "tree"; size?: number }>;
      }>(
        `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`
      );
      remoteItems = refResp.tree
        .filter((entry) => !entry.path.startsWith(".git/"))
        .map((entry) => {
          const name = entry.path.split("/").pop() ?? entry.path;
          return {
            relPath: entry.path,
            name,
            isDir: entry.type === "tree",
            size: entry.size ?? 0,
            mtimeMs: Date.now(),
          };
        });
      remoteTreeCache.set(cacheKey, remoteItems);
    }

    const draft = getRepoDraft(parsed.owner, parsed.repo, branch);
    const deletedSet = new Set(draft.deleted);
    const map = new Map<string, FileTreeItem>();

    for (const item of remoteItems) {
      if (deletedSet.has(item.relPath)) continue;
      map.set(item.relPath, item);
    }
    for (const dirPath of draft.dirs) {
      if (!deletedSet.has(dirPath) && !map.has(dirPath)) {
        map.set(dirPath, {
          relPath: dirPath,
          name: dirPath.split("/").pop() ?? dirPath,
          isDir: true,
          size: 0,
          mtimeMs: Date.now(),
        });
      }
    }
    for (const [filePath, content] of Object.entries(draft.modified)) {
      if (deletedSet.has(filePath)) continue;
      map.set(filePath, {
        relPath: filePath,
        name: filePath.split("/").pop() ?? filePath,
        isDir: false,
        size: content.length,
        mtimeMs: Date.now(),
      });
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.relPath.localeCompare(b.relPath);
    });
  },

  readFile: async (workspaceId: string, relPath: string): Promise<string> => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) throw new Error("Invalid GitHub workspace ID");
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const draft = getRepoDraft(parsed.owner, parsed.repo, branch);

    if (relPath in draft.modified) {
      return draft.modified[relPath] ?? "";
    }

    const contentKey = `${draftKey(parsed.owner, parsed.repo, branch)}:${relPath}`;
    if (remoteContentCache.has(contentKey)) {
      return remoteContentCache.get(contentKey) ?? "";
    }

    const resp = await ghFetch<{
      content?: string;
      encoding?: string;
      type?: string;
    }>(
      `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/contents/${encodeGitHubPath(relPath)}?ref=${encodeURIComponent(branch)}`
    );
    const text =
      resp.encoding === "base64" && resp.content
        ? decodeBase64Utf8(resp.content)
        : (resp.content ?? "");
    remoteContentCache.set(contentKey, text);
    return text;
  },

  writeFile: (
    workspaceId: string,
    payload: { path: string; content?: string; isDir?: boolean }
  ): void => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) return;
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const draft = getRepoDraft(parsed.owner, parsed.repo, branch);
    const cleanPath = payload.path.replace(/^\/+/, "");

    draft.deleted = draft.deleted.filter((p) => p !== cleanPath);
    if (payload.isDir) {
      if (!draft.dirs.includes(cleanPath)) draft.dirs.push(cleanPath);
    } else {
      draft.modified[cleanPath] = payload.content ?? "";
    }
    setRepoDraft(parsed.owner, parsed.repo, branch, draft);
  },

  deleteFile: (workspaceId: string, relPath: string): void => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) return;
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const draft = getRepoDraft(parsed.owner, parsed.repo, branch);
    const cleanPath = relPath.replace(/^\/+/, "");

    delete draft.modified[cleanPath];
    draft.dirs = draft.dirs.filter((d) => d !== cleanPath);
    if (!draft.deleted.includes(cleanPath)) draft.deleted.push(cleanPath);
    setRepoDraft(parsed.owner, parsed.repo, branch, draft);
  },

  getDirtySummary: (workspaceId: string): { count: number; paths: string[] } => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) return { count: 0, paths: [] };
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const draft = getRepoDraft(parsed.owner, parsed.repo, branch);
    const paths = [
      ...Object.keys(draft.modified),
      ...draft.deleted.map((p) => `${p} (deleted)`),
    ];
    return { count: paths.length, paths };
  },

  commitAndPush: async (
    workspaceId: string,
    message: string
  ): Promise<{ commitSha: string; commitUrl: string; filesCommitted: number }> => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) throw new Error("Not a GitHub repository workspace.");
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const draft = getRepoDraft(parsed.owner, parsed.repo, branch);
    const modifiedEntries = Object.entries(draft.modified);
    const deletedPaths = draft.deleted;

    if (modifiedEntries.length === 0 && deletedPaths.length === 0) {
      throw new Error("No uncommitted changes in this repository.");
    }

    const basePath = `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
    const refData = await ghFetch<{ object: { sha: string } }>(
      `${basePath}/git/ref/heads/${encodeURIComponent(branch)}`
    );
    const parentCommitSha = refData.object.sha;

    const parentCommit = await ghFetch<{ tree: { sha: string } }>(
      `${basePath}/git/commits/${parentCommitSha}`
    );

    const treeItems: Array<{
      path: string;
      mode: "100644";
      type: "blob";
      sha: string | null;
    }> = [];

    for (const [filePath, content] of modifiedEntries) {
      const blob = await ghFetch<{ sha: string }>(`${basePath}/git/blobs`, {
        method: "POST",
        body: JSON.stringify({
          content: encodeUtf8Base64(content),
          encoding: "base64",
        }),
      });
      treeItems.push({
        path: filePath,
        mode: "100644",
        type: "blob",
        sha: blob.sha,
      });
    }

    for (const delPath of deletedPaths) {
      treeItems.push({
        path: delPath,
        mode: "100644",
        type: "blob",
        sha: null,
      });
    }

    const newTree = await ghFetch<{ sha: string }>(`${basePath}/git/trees`, {
      method: "POST",
      body: JSON.stringify({
        base_tree: parentCommit.tree.sha,
        tree: treeItems,
      }),
    });

    const newCommit = await ghFetch<{ sha: string; html_url: string }>(
      `${basePath}/git/commits`,
      {
        method: "POST",
        body: JSON.stringify({
          message: message.trim() || "Update files from Imladris on Web",
          tree: newTree.sha,
          parents: [parentCommitSha],
        }),
      }
    );

    await ghFetch(`${basePath}/git/refs/heads/${encodeURIComponent(branch)}`, {
      method: "PATCH",
      body: JSON.stringify({ sha: newCommit.sha, force: false }),
    });

    // Clear drafts and refresh caches
    setRepoDraft(parsed.owner, parsed.repo, branch, {
      modified: {},
      deleted: [],
      dirs: [],
    });
    githubStore.refreshFromRemote(workspaceId);

    return {
      commitSha: newCommit.sha,
      commitUrl:
        newCommit.html_url ??
        `https://github.com/${parsed.owner}/${parsed.repo}/commit/${newCommit.sha}`,
      filesCommitted: modifiedEntries.length + deletedPaths.length,
    };
  },

  refreshFromRemote: (workspaceId: string): void => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) return;
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const cacheKey = draftKey(parsed.owner, parsed.repo, branch);
    remoteTreeCache.delete(cacheKey);
    for (const key of remoteContentCache.keys()) {
      if (key.startsWith(`${cacheKey}:`)) {
        remoteContentCache.delete(key);
      }
    }
    notifyListeners();
  },

  listFileCommits: async (
    workspaceId: string,
    relPath: string
  ): Promise<DocumentSnapshotMeta[]> => {
    const parsed = parseGitHubWorkspaceId(workspaceId);
    if (!parsed) return [];
    const branch = getRepoBranch(parsed.owner, parsed.repo);
    const commits = await ghFetch<
      Array<{
        sha: string;
        commit: {
          message: string;
          author?: { name?: string; date?: string };
        };
      }>
    >(
      `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/commits?path=${encodeURIComponent(relPath)}&sha=${encodeURIComponent(branch)}&per_page=20`
    );
    return commits.map((c) => ({
      id: c.sha,
      relPath,
      sha256Hash: c.sha,
      message: c.commit.message,
      isCheckpoint: true,
      updatedBy: c.commit.author?.name ?? parsed.owner,
      updatedByName: c.commit.author?.name ?? parsed.owner,
      updatedAt: c.commit.author?.date
        ? new Date(c.commit.author.date).getTime()
        : Date.now(),
    }));
  },
};
