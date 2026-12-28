// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import type {
  AccessLevel,
  AdminUserSummary,
  AuditEventRecord,
  BioEntityRecord,
  CommentMessage,
  CommentThread,
  CommunityPluginEntry,
  ComputeJob,
  DataGridPage,
  Department,
  DocumentSnapshotMeta,
  ElectronicSignature,
  EnvVariable,
  ExecuteEngine,
  ExecuteResponse,
  ExportFormat,
  InstitutionalTemplate,
  QualAuditEntry,
  QualBiostatReport,
  QualCode,
  QualGraph,
  QualSegment,
  ReviewLink,
  Role,
  SsoProtocol,
  SsoProviderPublic,
  SystemRole,
  ToolchainProfile,
  User,
  Workspace,
  WorkspaceMember,
} from "@imladris/shared";
import { localStandaloneApi } from "./localStore";
import {
  getEnvDefaultApiUrl,
  githubStore,
  isGitHubMode,
  isGitHubWorkspaceId,
} from "./githubStore";

export interface AlphaFoldSummary {
  entryId: string;
  uniprotAccession: string;
  gene: string;
  organism: string;
  sequenceLength: number;
  meanPlddt: number;
  plddtPerResidue: number[];
  pdbUrl: string;
  cifUrl: string;
  paeUrl: string;
}

export interface GalaxyHistory {
  id: string;
  name: string;
  updateTime?: string | null;
  published?: boolean;
}

export interface GalaxyDataset {
  id: string;
  hid?: number;
  name: string;
  extension?: string;
  state?: string;
  historyId?: string;
}

function buildPlddtBarsFromFractions(
  globalPlddt: number,
  fractions?: { veryHigh?: number; confident?: number; low?: number; veryLow?: number }
): number[] {
  const bins = 48;
  if (!fractions) {
    return Array.from({ length: bins }, () => Math.max(0, Math.min(100, globalPlddt || 75)));
  }
  const vh = Math.round((fractions.veryHigh ?? 0) * bins);
  const cf = Math.round((fractions.confident ?? 0) * bins);
  const lo = Math.round((fractions.low ?? 0) * bins);
  const vl = Math.max(0, bins - vh - cf - lo);
  const bars: number[] = [];
  for (let i = 0; i < vh; i++) bars.push(95);
  for (let i = 0; i < cf; i++) bars.push(80);
  for (let i = 0; i < lo; i++) bars.push(60);
  for (let i = 0; i < vl; i++) bars.push(38);
  return bars.length > 0 ? bars : Array.from({ length: bins }, () => globalPlddt || 75);
}

export interface FileTreeItem {
  relPath: string;
  name: string;
  isDir: boolean;
  size: number;
  mtimeMs: number;
  languageId?: string;
}

export interface WorkspaceWithRole extends Workspace {
  role: Role;
}

const SERVER_URL_KEY = "imladris_web_server_url";
const STANDALONE_MODE_KEY = "imladris_web_standalone_mode";

export function getConfiguredServerUrl(): string {
  try {
    return localStorage.getItem(SERVER_URL_KEY) ?? getEnvDefaultApiUrl();
  } catch {
    return getEnvDefaultApiUrl();
  }
}

export function setConfiguredServerUrl(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, "");
    if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
    else localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    // ignore
  }
}

export function isBrowserStandaloneMode(): boolean {
  try {
    return localStorage.getItem(STANDALONE_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isClientOnlyMode(): boolean {
  return isBrowserStandaloneMode() || isGitHubMode();
}

export function setBrowserStandaloneMode(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(STANDALONE_MODE_KEY, "1");
    else localStorage.removeItem(STANDALONE_MODE_KEY);
  } catch {
    // ignore
  }
}

function resolveApiUrl(path: string): string {
  const base = getConfiguredServerUrl();
  return base ? `${base}${path}` : path;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(resolveApiUrl(url), {
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({ error: resp.statusText }));
    throw new Error((errBody as { error?: string }).error ?? `HTTP ${resp.status}`);
  }
  return (await resp.json()) as T;
}

export const api = {
  me: async () => {
    if (isGitHubMode()) {
      const ghUser = githubStore.getUser();
      if (ghUser) {
        return {
          user: ghUser,
          authMode: "local" as const,
        };
      }
    }
    if (isBrowserStandaloneMode()) {
      return {
        user: localStandaloneApi.getUser(),
        authMode: "local" as const,
      };
    }
    return requestJson<{ user: User; authMode: "local" | "team" }>("/api/auth/me");
  },

  enterStandaloneMode: async (): Promise<{ user: User }> => {
    setBrowserStandaloneMode(true);
    return { user: localStandaloneApi.getUser() };
  },

  login: (email: string, password: string) => {
    setBrowserStandaloneMode(false);
    return requestJson<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },
  register: (
    email: string,
    displayName: string,
    password: string,
    inviteToken?: string
  ) => {
    setBrowserStandaloneMode(false);
    return requestJson<{ user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        email,
        displayName,
        password,
        ...(inviteToken ? { inviteToken } : {}),
      }),
    });
  },
  logout: async () => {
    if (isGitHubMode()) {
      githubStore.signOut();
    }
    if (isBrowserStandaloneMode()) {
      setBrowserStandaloneMode(false);
      return { ok: true };
    }
    if (isGitHubMode()) {
      return { ok: true };
    }
    return requestJson<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
  },

  listWorkspaces: async () => {
    if (isGitHubMode()) {
      return {
        workspaces: [
          ...githubStore.listWorkspaces(),
          ...localStandaloneApi.listWorkspaces(),
        ],
      };
    }
    if (isBrowserStandaloneMode()) {
      return { workspaces: localStandaloneApi.listWorkspaces() };
    }
    return requestJson<{ workspaces: WorkspaceWithRole[] }>("/api/workspaces");
  },
  createWorkspace: async (name: string) => {
    if (isClientOnlyMode()) {
      return { workspace: localStandaloneApi.createWorkspace(name) };
    }
    return requestJson<{ workspace: WorkspaceWithRole }>("/api/workspaces", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  },
  createInvite: (workspaceId: string, role: Exclude<Role, "OWNER">) =>
    requestJson<{ invite: { token: string; role: Role; expiresAt: number } }>(
      `/api/workspaces/${workspaceId}/invites`,
      { method: "POST", body: JSON.stringify({ role, maxUses: 10 }) }
    ),
  acceptInvite: (token: string) =>
    requestJson<{ workspaceId: string; role: Role }>(
      `/api/invites/${encodeURIComponent(token)}/accept`,
      { method: "POST" }
    ),
  listMembers: async (workspaceId: string) => {
    if (isClientOnlyMode()) {
      const u = localStandaloneApi.getUser();
      return {
        members: [
          {
            userId: u.id,
            email: u.email,
            displayName: u.displayName,
            avatarColor: u.avatarColor,
            role: "OWNER" as Role,
            joinedAt: Date.now(),
          },
        ] as WorkspaceMember[],
      };
    }
    return requestJson<{ members: WorkspaceMember[] }>(
      `/api/workspaces/${workspaceId}/members`
    );
  },
  updateMemberRole: (
    workspaceId: string,
    userId: string,
    role: Exclude<Role, "OWNER">
  ) =>
    requestJson<{ member: { userId: string; role: Role } }>(
      `/api/workspaces/${workspaceId}/members/${userId}`,
      { method: "PATCH", body: JSON.stringify({ role }) }
    ),
  removeMember: (workspaceId: string, userId: string) =>
    requestJson<{ removedUserId: string }>(
      `/api/workspaces/${workspaceId}/members/${userId}`,
      { method: "DELETE" }
    ),
  listInvites: async (workspaceId: string) => {
    if (isClientOnlyMode()) return { invites: [] };
    return requestJson<{
      invites: Array<{
        token: string;
        role: Role;
        expiresAt: number;
        maxUses: number;
        useCount: number;
      }>;
    }>(`/api/workspaces/${workspaceId}/invites`);
  },
  revokeInvite: (workspaceId: string, token: string) =>
    requestJson<{ revoked: string }>(
      `/api/workspaces/${workspaceId}/invites/${encodeURIComponent(token)}`,
      { method: "DELETE" }
    ),

  listSnapshots: async (workspaceId: string, relPath: string) => {
    if (isGitHubWorkspaceId(workspaceId)) {
      return { snapshots: await githubStore.listFileCommits(workspaceId, relPath) };
    }
    if (isClientOnlyMode()) {
      return { snapshots: localStandaloneApi.listSnapshots(workspaceId, relPath) };
    }
    return requestJson<{ snapshots: DocumentSnapshotMeta[] }>(
      `/api/workspaces/${workspaceId}/snapshots?path=${encodeURIComponent(relPath)}`
    );
  },
  createRevision: async (workspaceId: string, path: string, message: string) => {
    if (isClientOnlyMode()) {
      return {
        revision: await localStandaloneApi.createRevision(workspaceId, path, message),
      };
    }
    return requestJson<{ revision: DocumentSnapshotMeta }>(
      `/api/workspaces/${workspaceId}/revisions`,
      { method: "POST", body: JSON.stringify({ path, message }) }
    );
  },
  getSnapshotDetail: async (workspaceId: string, snapshotId: string) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.getSnapshotDetail(workspaceId, snapshotId);
    }
    return requestJson<{
      snapshot: DocumentSnapshotMeta;
      content: string;
      diffAgainstCurrent: Array<{ type: "context" | "add" | "del"; line: string }>;
    }>(`/api/workspaces/${workspaceId}/snapshots/${snapshotId}`);
  },
  restoreSnapshot: async (workspaceId: string, snapshotId: string) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.restoreSnapshot(workspaceId, snapshotId);
    }
    return requestJson<{ restoredPath: string; content: string; revisionId: string }>(
      `/api/workspaces/${workspaceId}/snapshots/${snapshotId}/restore`,
      { method: "POST" }
    );
  },

  listComments: async (workspaceId: string, relPath: string) => {
    if (isClientOnlyMode()) {
      return { threads: localStandaloneApi.listComments(workspaceId, relPath) };
    }
    return requestJson<{ threads: CommentThread[] }>(
      `/api/workspaces/${workspaceId}/comments?path=${encodeURIComponent(relPath)}`
    );
  },
  createComment: async (
    workspaceId: string,
    payload: { path: string; anchorLine: number; anchorQuote: string; body: string }
  ) => {
    if (isClientOnlyMode()) {
      return { thread: localStandaloneApi.createComment(workspaceId, payload) };
    }
    return requestJson<{ thread: CommentThread }>(
      `/api/workspaces/${workspaceId}/comments`,
      { method: "POST", body: JSON.stringify(payload) }
    );
  },
  replyComment: async (workspaceId: string, threadId: string, body: string) => {
    if (isClientOnlyMode()) {
      return { message: localStandaloneApi.replyComment(workspaceId, threadId, body) };
    }
    return requestJson<{ message: CommentMessage }>(
      `/api/workspaces/${workspaceId}/comments/${threadId}/reply`,
      { method: "POST", body: JSON.stringify({ body }) }
    );
  },
  setCommentResolved: async (workspaceId: string, threadId: string, resolved: boolean) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.setCommentResolved(workspaceId, threadId, resolved);
    }
    return requestJson<{ id: string; resolved: boolean; resolvedAt: number | null }>(
      `/api/workspaces/${workspaceId}/comments/${threadId}`,
      { method: "PATCH", body: JSON.stringify({ resolved }) }
    );
  },
  deleteComment: async (workspaceId: string, threadId: string) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.deleteComment(workspaceId, threadId);
    }
    return requestJson<{ deleted: string }>(
      `/api/workspaces/${workspaceId}/comments/${threadId}`,
      { method: "DELETE" }
    );
  },
  getCommentsRebuttal: async (workspaceId: string, relPath: string) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.buildCommentRebuttal(workspaceId, relPath);
    }
    return requestJson<{
      path: string;
      openCount: number;
      resolvedCount: number;
      markdown: string;
    }>(`/api/workspaces/${workspaceId}/comments/rebuttal?path=${encodeURIComponent(relPath)}`);
  },
  exportCommentsJson: async (workspaceId: string, relPath: string) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.exportCommentsJson(workspaceId, relPath);
    }
    return requestJson<{
      schemaVersion: number;
      format: string;
      relPath: string;
      exportedAt: string;
      threads: CommentThread[];
    }>(`/api/workspaces/${workspaceId}/comments/export?path=${encodeURIComponent(relPath)}`);
  },
  mergeComments: async (
    workspaceId: string,
    payload: {
      path: string;
      threads: Array<{
        id?: string;
        anchorLine: number;
        anchorQuote: string;
        resolved?: boolean;
        messages: Array<{ authorName?: string; authorColor?: string; body: string; createdAt?: number }>;
      }>;
    }
  ) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.mergeComments(workspaceId, payload.path, payload.threads);
    }
    return requestJson<{ mergedThreads: number; mergedMessages: number; skipped: number }>(
      `/api/workspaces/${workspaceId}/comments/merge`,
      { method: "POST", body: JSON.stringify(payload) }
    );
  },

  listFiles: async (workspaceId: string) => {
    if (isGitHubWorkspaceId(workspaceId)) {
      return { files: await githubStore.listFiles(workspaceId) };
    }
    if (isClientOnlyMode()) {
      return { files: localStandaloneApi.listFiles(workspaceId) };
    }
    return requestJson<{ files: FileTreeItem[] }>(`/api/workspaces/${workspaceId}/files`);
  },
  readFile: async (workspaceId: string, relPath: string) => {
    if (isGitHubWorkspaceId(workspaceId)) {
      return {
        path: relPath,
        content: await githubStore.readFile(workspaceId, relPath),
      };
    }
    if (isClientOnlyMode()) {
      return {
        path: relPath,
        content: localStandaloneApi.readFile(workspaceId, relPath),
      };
    }
    return requestJson<{ path: string; content: string }>(
      `/api/workspaces/${workspaceId}/files/content?path=${encodeURIComponent(relPath)}`
    );
  },
  writeFile: async (
    workspaceId: string,
    payload: { path: string; content?: string; isDir?: boolean; renameFrom?: string }
  ) => {
    if (isGitHubWorkspaceId(workspaceId)) {
      githubStore.writeFile(workspaceId, payload);
      return { path: payload.path };
    }
    if (isClientOnlyMode()) {
      localStandaloneApi.writeFile(workspaceId, payload);
      return { path: payload.path };
    }
    return requestJson<{ path: string }>(`/api/workspaces/${workspaceId}/files`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  deleteFile: async (workspaceId: string, relPath: string) => {
    if (isGitHubWorkspaceId(workspaceId)) {
      githubStore.deleteFile(workspaceId, relPath);
      return { deleted: relPath };
    }
    if (isClientOnlyMode()) {
      localStandaloneApi.deleteFile(workspaceId, relPath);
      return { deleted: relPath };
    }
    return requestJson<{ deleted: string }>(
      `/api/workspaces/${workspaceId}/files?path=${encodeURIComponent(relPath)}`,
      { method: "DELETE" }
    );
  },

  execute: async (
    workspaceId: string,
    payload: { engine: ExecuteEngine; code: string; chunkId?: string }
  ) => {
    if (isClientOnlyMode()) {
      return {
        engine: payload.engine,
        ok: false,
        stdout: "",
        stderr:
          "Server kernel execution is disabled in Browser Standalone Mode. Connect to a self-hosted Imladris on Web server or use Imladris Desktop to run R/Python.",
        plots: [],
        durationMs: 0,
        chunkId: payload.chunkId,
      };
    }
    return requestJson<ExecuteResponse & { env?: EnvVariable[] }>(
      `/api/workspaces/${workspaceId}/execute`,
      { method: "POST", body: JSON.stringify(payload) }
    );
  },
  restartKernel: async (workspaceId: string) => {
    if (isClientOnlyMode()) return { ok: true };
    return requestJson<{ ok: boolean }>(`/api/workspaces/${workspaceId}/restart-kernel`, {
      method: "POST",
    });
  },
  getEnvironment: async (workspaceId: string) => {
    if (isClientOnlyMode()) return { variables: [] };
    return requestJson<{ variables: EnvVariable[] }>(
      `/api/workspaces/${workspaceId}/environment`
    );
  },

  exportDocument: async (workspaceId: string, path: string, format: ExportFormat) => {
    if (isClientOnlyMode()) {
      localStandaloneApi.downloadExport(workspaceId, path, format);
      return { outputRelPath: path, sizeBytes: 0 };
    }
    return requestJson<{ outputRelPath: string; sizeBytes: number }>(
      `/api/workspaces/${workspaceId}/export`,
      { method: "POST", body: JSON.stringify({ path, format }) }
    );
  },

  resolveCitation: (id: string) =>
    requestJson<{
      key: string;
      title: string;
      authors: string[];
      year: string;
      bibtex: string;
    }>(`/api/citations/resolve?id=${encodeURIComponent(id)}`),

  chatAi: (
    messages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
    provider?: "local" | "cloud",
    model?: string,
    opts?: { temperature?: number; phiLock?: boolean }
  ) =>
    requestJson<{ reply: string; provider: string }>("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        messages,
        provider,
        model,
        ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
        ...(opts?.phiLock !== undefined ? { phiLock: opts.phiLock } : {}),
      }),
    }),

  directEditAi: async (payload: {
    instruction: string;
    code: string;
    language?: string;
    quartoOptions?: string[];
    provider?: "local" | "cloud";
    model?: string;
    temperature?: number;
    phiLock?: boolean;
  }) => {
    if (isClientOnlyMode()) {
      const lines = payload.code.split("\n");
      const preservedOptions = lines.filter((l) => /^\s*#\|/.test(l)).map((l) => l.trim());
      const body = lines.filter((l) => !/^\s*#\|/.test(l)).join("\n");
      const proposedBody = `# Elrond AI preview (${payload.instruction})\n${body}`;
      const editedCode =
        preservedOptions.length > 0
          ? `${preservedOptions.join("\n")}\n${proposedBody}`
          : proposedBody;
      return {
        editedCode,
        diffSummary: "+1 / -0 lines (Browser Standalone preview — connect self-hosted Ollama for live LLM edits)",
        preservedOptions,
      };
    }
    return requestJson<{
      editedCode: string;
      diffSummary: string;
      preservedOptions: string[];
    }>("/api/ai/direct-edit", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  listPlugins: async () => {
    if (isClientOnlyMode()) return { plugins: [] };
    return requestJson<{ plugins: CommunityPluginEntry[] }>("/api/plugins/registry");
  },

  adminListUsers: () =>
    requestJson<{
      users: AdminUserSummary[];
      workspaces: Array<{ id: string; slug: string; name: string; ownerId: string }>;
    }>("/api/admin/users"),
  adminCreateUser: (payload: {
    email: string;
    displayName: string;
    password: string;
    systemRole: SystemRole;
    accessLevel: AccessLevel;
    disabled?: boolean;
    workspaceId?: string;
    workspaceRole?: Role;
  }) =>
    requestJson<{ user: AdminUserSummary }>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminUpdateUser: (
    userId: string,
    payload: {
      displayName?: string;
      systemRole?: SystemRole;
      accessLevel?: AccessLevel;
      disabled?: boolean;
      password?: string;
    }
  ) =>
    requestJson<{ user: AdminUserSummary | null }>(`/api/admin/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  adminGetUserWorkspaces: (userId: string) =>
    requestJson<{
      memberships: Array<{
        workspaceId: string;
        name: string;
        slug: string;
        role: Role;
        joinedAt: number;
      }>;
    }>(`/api/admin/users/${userId}/workspaces`),
  adminAssignUserWorkspace: (userId: string, workspaceId: string, role: Role) =>
    requestJson<{ workspaceId: string; userId: string; role: Role }>(
      `/api/admin/users/${userId}/workspaces/${workspaceId}`,
      { method: "PUT", body: JSON.stringify({ role }) }
    ),
  adminRemoveUserWorkspace: (userId: string, workspaceId: string) =>
    requestJson<{ removed: boolean; userId: string; workspaceId: string }>(
      `/api/admin/users/${userId}/workspaces/${workspaceId}`,
      { method: "DELETE" }
    ),

  // 1. SSO & Identity
  listAuthProviders: async () => {
    try {
      return await requestJson<{ providers: SsoProviderPublic[] }>("/api/auth/providers");
    } catch {
      return { providers: [] };
    }
  },
  getSsoStartUrl: (providerId: string) => resolveApiUrl(`/api/auth/sso/${providerId}/start`),
  adminListSsoProviders: () =>
    requestJson<{
      providers: Array<{
        id: string;
        name: string;
        protocol: SsoProtocol;
        enabled: boolean;
        issuerUrl: string;
        clientId: string;
        scopes: string;
        roleMappingJson: string;
      }>;
    }>("/api/admin/sso/providers"),
  adminCreateSsoProvider: (payload: {
    name: string;
    protocol: SsoProtocol;
    issuerUrl: string;
    clientId: string;
    clientSecret: string;
    scopes: string;
  }) =>
    requestJson<{ provider: { id: string } }>("/api/admin/sso/providers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminToggleSsoProvider: (id: string, enabled: boolean) =>
    requestJson<{ ok: boolean }>(`/api/admin/sso/providers/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    }),
  adminDeleteSsoProvider: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/admin/sso/providers/${id}`, {
      method: "DELETE",
    }),

  // 2. Classroom & Assignments
  listCourses: () =>
    requestJson<{
      courses: Array<{
        id: string;
        code: string;
        title: string;
        term: string;
        templateWorkspaceId: string | null;
        myRole: string;
      }>;
    }>("/api/classroom/courses"),
  createCourse: (payload: {
    code: string;
    title: string;
    term: string;
    templateWorkspaceId?: string;
  }) =>
    requestJson<{ course: { id: string; code: string; title: string } }>(
      "/api/classroom/courses",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  syncCourseRoster: (
    courseId: string,
    members: Array<{ email: string; displayName: string; role: "INSTRUCTOR" | "TA" | "STUDENT" }>
  ) =>
    requestJson<{ enrolled: number }>(`/api/classroom/courses/${courseId}/roster`, {
      method: "POST",
      body: JSON.stringify({ members }),
    }),
  listCourseAssignments: (courseId: string) =>
    requestJson<{
      assignments: Array<{
        id: string;
        title: string;
        instructions: string;
        dueAt: number | null;
        locked: boolean;
        submissions: Array<{
          id: string;
          studentId: string;
          studentEmail: string;
          studentName: string;
          workspaceId: string;
          status: string;
          grade: string | null;
          feedback: string | null;
          snapshotHash: string | null;
          submittedAt: number | null;
        }>;
      }>;
    }>(`/api/classroom/courses/${courseId}/assignments`),
  createCourseAssignment: (
    courseId: string,
    payload: { title: string; instructions: string }
  ) =>
    requestJson<{ assignment: { id: string }; forksCreated: number }>(
      `/api/classroom/courses/${courseId}/assignments`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  submitAssignment: (assignmentId: string) =>
    requestJson<{ status: string; snapshotHash: string; submittedAt: number }>(
      `/api/classroom/assignments/${assignmentId}/submit`,
      { method: "POST" }
    ),
  gradeSubmission: (submissionId: string, grade: string, feedback: string) =>
    requestJson<{ ok: boolean }>(`/api/classroom/submissions/${submissionId}/grade`, {
      method: "POST",
      body: JSON.stringify({ grade, feedback }),
    }),

  // 3. Multi-Environment Toolchains
  listToolchains: async () => {
    if (isClientOnlyMode()) return { toolchains: [] as ToolchainProfile[] };
    return requestJson<{ toolchains: ToolchainProfile[] }>("/api/toolchains");
  },
  pinWorkspaceToolchain: (workspaceId: string, toolchainId: string) =>
    requestJson<{ workspaceId: string; toolchainId: string }>(
      `/api/workspaces/${workspaceId}/toolchain`,
      { method: "PATCH", body: JSON.stringify({ toolchainId }) }
    ),
  adminListToolchains: () =>
    requestJson<{ toolchains: ToolchainProfile[] }>("/api/admin/toolchains"),
  adminCreateToolchain: (payload: {
    name: string;
    language: "python" | "r" | "julia" | "quarto";
    imageRef: string;
    packages: string[];
  }) =>
    requestJson<{ toolchain: ToolchainProfile }>("/api/admin/toolchains", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminToggleToolchain: (id: string, enabled: boolean) =>
    requestJson<{ ok: boolean }>(`/api/admin/toolchains/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    }),

  // 4. Compliance Audit & 21 CFR Part 11 Electronic Signatures
  adminListAudit: (action?: string) =>
    requestJson<{ events: AuditEventRecord[] }>(
      `/api/admin/audit?limit=150${action ? `&action=${encodeURIComponent(action)}` : ""}`
    ),
  getAuditExportUrl: (format: "csv" | "json") =>
    resolveApiUrl(`/api/admin/audit/export?format=${format}`),
  listSignatures: (workspaceId: string, relPath?: string) =>
    requestJson<{ signatures: ElectronicSignature[] }>(
      `/api/workspaces/${workspaceId}/signatures${relPath ? `?path=${encodeURIComponent(relPath)}` : ""}`
    ),
  signDocument: (
    workspaceId: string,
    payload: { path: string; meaning: string; reason: string; password: string }
  ) =>
    requestJson<{ signature: ElectronicSignature }>(
      `/api/workspaces/${workspaceId}/signatures`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  // 6. Double-Blind Peer Review Links
  listReviewLinks: (workspaceId: string) =>
    requestJson<{ links: ReviewLink[] }>(`/api/workspaces/${workspaceId}/review-links`),
  createReviewLink: (
    workspaceId: string,
    payload: { label: string; blindAuthors: boolean; expiresInHours: number }
  ) =>
    requestJson<{ link: ReviewLink }>(`/api/workspaces/${workspaceId}/review-links`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeReviewLink: (workspaceId: string, token: string) =>
    requestJson<{ revoked: boolean }>(
      `/api/workspaces/${workspaceId}/review-links/${encodeURIComponent(token)}`,
      { method: "DELETE" }
    ),

  // 7. Git Sync & Zenodo/Dataverse Archival
  getGitStatus: (workspaceId: string) =>
    requestJson<{
      remote: { remoteUrl: string; branch: string; lastCommitHash: string | null } | null;
      status: string;
    }>(`/api/workspaces/${workspaceId}/git`),
  configureGit: (workspaceId: string, remoteUrl: string, branch: string) =>
    requestJson<{ ok: boolean }>(`/api/workspaces/${workspaceId}/git/config`, {
      method: "POST",
      body: JSON.stringify({ remoteUrl, branch }),
    }),
  syncGit: (
    workspaceId: string,
    action: "status" | "commit" | "pull" | "push",
    message: string
  ) =>
    requestJson<{ ok: boolean; output: string; commitHash: string | null }>(
      `/api/workspaces/${workspaceId}/git/sync`,
      { method: "POST", body: JSON.stringify({ action, message }) }
    ),
  depositArchive: (
    workspaceId: string,
    payload: {
      provider: "zenodo" | "zenodo-sandbox" | "dataverse";
      title: string;
      description: string;
      apiToken?: string;
    }
  ) =>
    requestJson<{
      archiveFileName: string;
      depositId: string | null;
      doiUrl: string | null;
      fileCount: number;
    }>(`/api/workspaces/${workspaceId}/archive/deposit`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // 8. Institutional Templates & Zotero Group Libraries
  listTemplates: () =>
    requestJson<{ templates: InstitutionalTemplate[] }>("/api/hub/templates"),
  instantiateTemplate: (templateId: string, name?: string) =>
    requestJson<{ workspace: WorkspaceWithRole }>(
      `/api/hub/templates/${templateId}/instantiate`,
      { method: "POST", body: JSON.stringify({ name }) }
    ),
  listZoteroLibraries: () =>
    requestJson<{
      libraries: Array<{
        id: string;
        name: string;
        groupId: string;
        bibtexCache: string;
        syncedAt: number;
      }>;
    }>("/api/hub/zotero"),
  syncZoteroLibrary: (payload: {
    name: string;
    groupId: string;
    apiKey?: string;
    bibtexFallback?: string;
  }) =>
    requestJson<{ library: { id: string } }>("/api/hub/zotero/sync", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // 9. Departments & Delegated Sub-Admins
  listDepartments: () =>
    requestJson<{ departments: Department[] }>("/api/departments"),
  createDepartment: (name: string, quotaMb: number) =>
    requestJson<{ department: Department }>("/api/departments", {
      method: "POST",
      body: JSON.stringify({ name, quotaMb }),
    }),
  listDepartmentMembers: (deptId: string) =>
    requestJson<{
      members: Array<{
        userId: string;
        email: string;
        displayName: string;
        role: "DEPT_ADMIN" | "MEMBER";
      }>;
    }>(`/api/departments/${deptId}/members`),
  addDepartmentMember: (
    deptId: string,
    email: string,
    role: "DEPT_ADMIN" | "MEMBER"
  ) =>
    requestJson<{ ok: boolean }>(`/api/departments/${deptId}/members`, {
      method: "POST",
      body: JSON.stringify({ email, role }),
    }),

  // 10. HPC / Slurm & GPU Queue Offloading
  listHpcJobs: (workspaceId: string) =>
    requestJson<{ jobs: ComputeJob[] }>(`/api/workspaces/${workspaceId}/hpc/jobs`),
  submitHpcJob: (
    workspaceId: string,
    payload: {
      engine: ExecuteEngine;
      target: "gpu-a100" | "slurm-highmem" | "k8s-gpu" | "local";
      code: string;
    }
  ) =>
    requestJson<{ job: ComputeJob }>(`/api/workspaces/${workspaceId}/hpc/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  cancelHpcJob: (workspaceId: string, jobId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/workspaces/${workspaceId}/hpc/jobs/${jobId}/cancel`,
      { method: "POST" }
    ),

  // 11. DataGrid Viewer (CSV, TSV, CSV.GZ, VCF, BED, GTF & Live DataFrames)
  getDataGrid: async (
    workspaceId: string,
    opts: {
      path?: string;
      varName?: string;
      page?: number;
      colPage?: number;
      rowLimit?: number;
      colLimit?: number;
      sortCol?: string;
      sortDir?: "asc" | "desc";
      filter?: string;
    }
  ): Promise<DataGridPage> => {
    const rowLimit = opts.rowLimit ?? 100;
    const colLimit = opts.colLimit ?? 50;
    const rowOffset = (opts.page ?? 0) * rowLimit;
    const colOffset = (opts.colPage ?? 0) * colLimit;

    if (isClientOnlyMode()) {
      if (opts.varName) {
        throw new Error(
          "Live kernel DataFrame inspection requires Imladris Desktop or self-hosted Imladris on Web."
        );
      }
      if (!opts.path) throw new Error("No dataset path specified");
      return localStandaloneApi.getDataGrid(workspaceId, opts.path, {
        rowOffset,
        rowLimit,
        colOffset,
        colLimit,
        sortBy: opts.sortCol,
        sortDir: opts.sortDir,
        search: opts.filter,
      });
    }

    const params = new URLSearchParams();
    if (opts.path) params.set("path", opts.path);
    if (opts.varName) params.set("varName", opts.varName);
    params.set("rowOffset", String(rowOffset));
    params.set("rowLimit", String(rowLimit));
    params.set("colOffset", String(colOffset));
    params.set("colLimit", String(colLimit));
    if (opts.sortCol) params.set("sortBy", opts.sortCol);
    if (opts.sortDir) params.set("sortDir", opts.sortDir);
    if (opts.filter) params.set("search", opts.filter);

    return requestJson<DataGridPage>(
      `/api/workspaces/${workspaceId}/datagrid?${params.toString()}`
    );
  },

  // 12. Qualitative Analysis Workbench
  qualListCodes: async (workspaceId: string) => {
    if (isClientOnlyMode()) {
      return { codes: localStandaloneApi.qualListCodes(workspaceId) };
    }
    const res = await requestJson<{ codes: QualCode[] }>(
      `/api/workspaces/${workspaceId}/qual/codes`
    );
    return {
      codes: res.codes.map((c) => ({
        ...c,
        id: c.id.startsWith(`${workspaceId}::`) ? c.id.slice(workspaceId.length + 2) : c.id,
      })),
    };
  },
  qualCreateCode: async (
    workspaceId: string,
    payload: {
      id?: string;
      label: string;
      color: string;
      domain?: string;
      parentId?: string | null;
      description?: string;
    }
  ) => {
    if (isClientOnlyMode()) {
      const code: QualCode = {
        id:
          payload.id ||
          payload.label
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, "_")
            .slice(0, 24),
        label: payload.label,
        color: payload.color,
        domain: payload.domain ?? "clinical",
        parentId: payload.parentId ?? null,
        description: payload.description ?? "",
      };
      return { code: localStandaloneApi.qualCreateCode(workspaceId, code) };
    }
    return requestJson<{ code: QualCode }>(
      `/api/workspaces/${workspaceId}/qual/codes`,
      { method: "POST", body: JSON.stringify(payload) }
    );
  },
  qualDeleteCode: async (workspaceId: string, codeId: string) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.qualDeleteCode(workspaceId, codeId);
    }
    return requestJson<{ deleted: string }>(
      `/api/workspaces/${workspaceId}/qual/codes/${encodeURIComponent(codeId)}`,
      { method: "DELETE" }
    );
  },
  qualSyncSpans: async (workspaceId: string, path: string, content: string) => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.qualSyncSpans(workspaceId, path, content);
    }
    const res = await requestJson<{
      segments: QualSegment[];
      sdvHash: string;
      auditEntry: QualAuditEntry;
    }>(`/api/workspaces/${workspaceId}/qual/sync`, {
      method: "POST",
      body: JSON.stringify({ path, content }),
    });
    return {
      segments: res.segments,
      syncedCount: res.segments.length,
      sdvHash: res.sdvHash,
    };
  },
  qualListSegments: async (workspaceId: string, blinded?: boolean) => {
    if (isClientOnlyMode()) {
      return { segments: localStandaloneApi.qualListSegments(workspaceId) };
    }
    return requestJson<{ segments: QualSegment[] }>(
      `/api/workspaces/${workspaceId}/qual/segments${blinded ? "?blinded=1" : ""}`
    );
  },
  qualGetBiostats: async (
    workspaceId: string,
    blinded?: boolean
  ): Promise<QualBiostatReport> => {
    if (isClientOnlyMode()) {
      return localStandaloneApi.qualGetBiostats(workspaceId);
    }
    const res = await requestJson<{ report: QualBiostatReport }>(
      `/api/workspaces/${workspaceId}/qual/biostats${blinded ? "?blinded=1" : ""}`
    );
    return res.report;
  },
  qualGetEvidence: async (
    workspaceId: string,
    format: "json" | "csv" | "tsv" | "qmd" = "json",
    blinded?: boolean
  ) => {
    const params = new URLSearchParams({ format });
    if (blinded) params.set("blinded", "1");
    return requestJson<{
      rows: Array<Record<string, unknown>>;
      exported: string;
    }>(`/api/workspaces/${workspaceId}/qual/evidence?${params.toString()}`);
  },
  qualGetNetwork: async (
    workspaceId: string,
    mode: "cooccurrence" | "bipartite" = "cooccurrence",
    blinded?: boolean
  ) => {
    if (isClientOnlyMode()) {
      return { graph: localStandaloneApi.qualGetNetwork(workspaceId, mode) };
    }
    const params = new URLSearchParams({ mode });
    if (blinded) params.set("blinded", "1");
    return requestJson<{ graph: QualGraph; serialized: string }>(
      `/api/workspaces/${workspaceId}/qual/network?${params.toString()}`
    );
  },
  qualImportNetwork: async (
    workspaceId: string,
    format: "cx2" | "graphml",
    data: string
  ) => {
    if (isClientOnlyMode()) {
      return { ok: true };
    }
    return requestJson<{ graph: QualGraph }>(
      `/api/workspaces/${workspaceId}/qual/network/import`,
      { method: "POST", body: JSON.stringify({ format, data }) }
    );
  },
  qualGetAudit: async (workspaceId: string) => {
    if (isClientOnlyMode()) {
      return { entries: localStandaloneApi.qualGetAudit(workspaceId) };
    }
    return requestJson<{ entries: QualAuditEntry[] }>(
      `/api/workspaces/${workspaceId}/qual/audit`
    );
  },

  // 13. Scientific Bridges (Yavanna, Taniquetil, Arekyer)
  yavannaUniProt: async (q: string): Promise<{ entity: BioEntityRecord }> => {
    if (isClientOnlyMode()) {
      const clean = q.trim().toUpperCase();
      const apiUrl = `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(clean)}.json`;
      const resp = await fetch(apiUrl, { headers: { Accept: "application/json" } });
      if (!resp.ok) throw new Error(`UniProtKB lookup failed (HTTP ${resp.status})`);
      const obj = (await resp.json()) as Record<string, unknown>;
      const acc = typeof obj.primaryAccession === "string" ? obj.primaryAccession : clean;
      const uniId = typeof obj.uniProtkbId === "string" ? obj.uniProtkbId : acc;
      const org = (obj.organism as { scientificName?: string } | undefined)?.scientificName ?? "Unknown";
      const seq = obj.sequence as { length?: number; molWeight?: number } | undefined;
      return {
        entity: {
          database: "UniProtKB",
          id: acc,
          symbol: uniId,
          name: uniId,
          organism: org,
          spec: seq?.length ? `Length: ${seq.length} aa | Mass: ${seq.molWeight ?? "?"} Da` : uniId,
          canonicalUrl: `https://www.uniprot.org/uniprotkb/${encodeURIComponent(acc)}/entry`,
          apiUrl,
        },
      };
    }
    const res = await requestJson<{ records: BioEntityRecord[] }>(
      `/api/bridges/yavanna/uniprot?q=${encodeURIComponent(q)}`
    );
    if (!res.records[0]) throw new Error(`No UniProtKB record found for '${q}'`);
    return { entity: res.records[0] };
  },

  yavannaEnsembl: async (query: string): Promise<{ entity: BioEntityRecord }> => {
    if (isClientOnlyMode()) {
      const [speciesPart, symPart] = query.includes(":")
        ? query.split(":", 2)
        : ["homo_sapiens", query];
      const sp = (speciesPart || "homo_sapiens").trim().toLowerCase();
      const sym = (symPart || query).trim();
      const apiUrl = sym.toUpperCase().startsWith("ENS")
        ? `https://rest.ensembl.org/lookup/id/${encodeURIComponent(sym.toUpperCase())}?content-type=application/json`
        : `https://rest.ensembl.org/lookup/symbol/${encodeURIComponent(sp)}/${encodeURIComponent(sym)}?content-type=application/json`;
      const resp = await fetch(apiUrl, { headers: { Accept: "application/json" } });
      if (!resp.ok) throw new Error(`Ensembl lookup failed (HTTP ${resp.status})`);
      const obj = (await resp.json()) as Record<string, unknown>;
      const geneId = typeof obj.id === "string" ? obj.id : sym;
      return {
        entity: {
          database: "Ensembl",
          id: geneId,
          symbol: typeof obj.display_name === "string" ? obj.display_name : sym,
          name: typeof obj.description === "string" ? obj.description : sym,
          organism: sp.replace(/_/g, " "),
          spec: `Chr ${String(obj.seq_region_name ?? "?")}:${String(obj.start ?? 0)}-${String(obj.end ?? 0)}`,
          canonicalUrl: `https://www.ensembl.org/id/${encodeURIComponent(geneId)}`,
          apiUrl,
        },
      };
    }
    const res = await requestJson<{ records: BioEntityRecord[] }>(
      `/api/bridges/yavanna/ensembl?query=${encodeURIComponent(query)}`
    );
    if (!res.records[0]) throw new Error(`No Ensembl record found for '${query}'`);
    return { entity: res.records[0] };
  },

  taniquetilAlphaFold: async (id: string): Promise<AlphaFoldSummary> => {
    if (isClientOnlyMode()) {
      const clean = id.trim().toUpperCase();
      const resp = await fetch(
        `https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(clean)}`
      );
      if (!resp.ok) throw new Error(`AlphaFold DB lookup failed (HTTP ${resp.status})`);
      const arr = (await resp.json()) as Array<Record<string, unknown>>;
      const pred = arr[0];
      if (!pred) throw new Error(`No AlphaFold prediction found for '${clean}'`);
      const globalPlddt = typeof pred.globalMetricValue === "number" ? pred.globalMetricValue : 0;
      return {
        entryId: String(pred.entryId ?? clean),
        uniprotAccession: String(pred.uniprotAccession ?? clean),
        gene: String(pred.gene ?? clean),
        organism: String(pred.organismScientificName ?? "Unknown"),
        sequenceLength:
          typeof pred.uniprotEnd === "number" && typeof pred.uniprotStart === "number"
            ? pred.uniprotEnd - pred.uniprotStart + 1
            : 0,
        meanPlddt: globalPlddt,
        plddtPerResidue: buildPlddtBarsFromFractions(globalPlddt, {
          veryHigh: Number(pred.fractionPlddtVeryHigh ?? 0),
          confident: Number(pred.fractionPlddtConfident ?? 0),
          low: Number(pred.fractionPlddtLow ?? 0),
          veryLow: Number(pred.fractionPlddtVeryLow ?? 0),
        }),
        pdbUrl: String(pred.pdbUrl ?? ""),
        cifUrl: String(pred.cifUrl ?? ""),
        paeUrl: String(pred.paeDocUrl ?? ""),
      };
    }
    const res = await requestJson<{
      entry: {
        entryId: string;
        uniprotAccession: string;
        gene: string;
        organism: string;
        sequenceLength: number;
        globalPlddt: number;
        plddtFractions?: {
          veryHigh?: number;
          confident?: number;
          low?: number;
          veryLow?: number;
        };
        pdbUrl: string;
        cifUrl: string;
        paeDocUrl: string;
      };
    }>(`/api/bridges/taniquetil/alphafold?id=${encodeURIComponent(id)}`);
    const e = res.entry;
    return {
      entryId: e.entryId,
      uniprotAccession: e.uniprotAccession,
      gene: e.gene,
      organism: e.organism,
      sequenceLength: e.sequenceLength,
      meanPlddt: e.globalPlddt,
      plddtPerResidue: buildPlddtBarsFromFractions(e.globalPlddt, e.plddtFractions),
      pdbUrl: e.pdbUrl,
      cifUrl: e.cifUrl,
      paeUrl: e.paeDocUrl,
    };
  },

  arekyerHistories: async (serverUrl: string, apiKey: string) => {
    if (isClientOnlyMode()) {
      throw new Error(
        "Galaxy API proxy requires self-hosted Imladris on Web or Imladris Desktop due to browser CORS."
      );
    }
    return requestJson<{ histories: GalaxyHistory[] }>("/api/bridges/arekyer/histories", {
      method: "POST",
      body: JSON.stringify({ serverUrl, apiKey }),
    });
  },

  arekyerDatasets: async (serverUrl: string, apiKey: string, historyId: string) => {
    if (isClientOnlyMode()) {
      throw new Error(
        "Galaxy API proxy requires self-hosted Imladris on Web or Imladris Desktop due to browser CORS."
      );
    }
    return requestJson<{ datasets: GalaxyDataset[] }>("/api/bridges/arekyer/datasets", {
      method: "POST",
      body: JSON.stringify({ serverUrl, apiKey, historyId }),
    });
  },
};
