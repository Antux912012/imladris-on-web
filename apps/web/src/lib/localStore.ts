// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import {
  buildQualNetwork,
  computeQualBiostats,
  computeSdvHashSync,
  parseQualSpans,
  parseTabularData,
  type CommentMessage,
  type CommentThread,
  type DataGridOptions,
  type DataGridPage,
  type DocumentSnapshotMeta,
  type ExportFormat,
  type QualAuditEntry,
  type QualBiostatReport,
  type QualCode,
  type QualGraph,
  type QualSegment,
  type User,
} from "@imladris/shared";
import type { FileTreeItem, WorkspaceWithRole } from "./api";

const STORAGE_KEY = "imladris_web_standalone_v1";

const STARTER_QMD = `---
title: "Reproducible Analysis"
author: "Researcher"
format: html
---

# Introduction

Welcome to **Imladris on Web** running in Browser Standalone Mode.
Edit Markdown, LaTeX math ($E = mc^2$), and code chunks with live preview.

$$
\\hat{\\beta} = (X^{\\top} X)^{-1} X^{\\top} y
$$

\`\`\`{python}
#| label: summary-stats
values = [12.4, 15.1, 14.8, 16.2, 13.9]
print("Mean:", round(sum(values) / len(values), 2))
\`\`\`
`;

const STARTER_BIB = `@article{knuth1984literate,
  title={Literate Programming},
  author={Knuth, Donald E.},
  journal={The Computer Journal},
  volume={27},
  number={2},
  pages={97--111},
  year={1984}
}
`;

interface StoredSnapshot extends DocumentSnapshotMeta {
  content: string;
}

interface StoredWorkspace {
  meta: WorkspaceWithRole;
  files: Record<string, { content: string; isDir: boolean; mtimeMs: number }>;
  snapshots: Record<string, StoredSnapshot[]>;
  comments: Record<string, CommentThread[]>;
  qualCodes?: QualCode[];
  qualSegments?: QualSegment[];
  qualAudit?: QualAuditEntry[];
}

interface StandaloneDb {
  user: User;
  workspaces: Record<string, StoredWorkspace>;
}

function createDefaultDb(): StandaloneDb {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const wsId = "local-sandbox";
  const user: User = {
    id: "local-browser-user",
    email: "browser@imladris.local",
    displayName: "Local Researcher",
    avatarColor: "#3584e4",
    createdAt: nowIso,
  };
  return {
    user,
    workspaces: {
      [wsId]: {
        meta: {
          id: wsId,
          slug: "research-sandbox",
          name: "Research Sandbox",
          kernelMode: "SHARED",
          ownerId: user.id,
          createdAt: nowIso,
          role: "OWNER",
        },
        files: {
          "main.qmd": { content: STARTER_QMD, isDir: false, mtimeMs: now },
          "references.bib": { content: STARTER_BIB, isDir: false, mtimeMs: now },
          "cohort_sample.csv": {
            content:
              "subject_id,arm,age,sex,biomarker_score,response\nS001,Treatment,54,F,14.2,1\nS002,Control,61,M,11.8,0\nS003,Treatment,49,F,16.5,1\nS004,Control,58,F,12.1,0\nS005,Treatment,63,M,15.9,1\n",
            isDir: false,
            mtimeMs: now,
          },
        },
        snapshots: {},
        comments: {},
        qualCodes: [
          { id: "ADHERENCE", label: "Treatment Adherence", color: "#3584e4", domain: "clinical" },
          { id: "ADVERSE_EVENT", label: "Adverse Event", color: "#c01c28", domain: "clinical" },
          { id: "EFFICACY", label: "Perceived Efficacy", color: "#26a269", domain: "clinical" },
        ],
        qualSegments: [],
        qualAudit: [],
      },
    },
  };
}

function loadDb(): StandaloneDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const db = createDefaultDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      return db;
    }
    return JSON.parse(raw) as StandaloneDb;
  } catch {
    return createDefaultDb();
  }
}

function saveDb(db: StandaloneDb): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota errors
  }
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(16).padStart(8, "0");
}

function computeSimpleDiff(
  oldText: string,
  newText: string
): Array<{ type: "context" | "add" | "del"; line: string }> {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  const out: Array<{ type: "context" | "add" | "del"; line: string }> = [];
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    if (a[i] === b[i] && a[i] !== undefined) {
      out.push({ type: "context", line: a[i]! });
    } else {
      if (a[i] !== undefined) out.push({ type: "del", line: a[i]! });
      if (b[i] !== undefined) out.push({ type: "add", line: b[i]! });
    }
  }
  return out;
}

export const localStandaloneApi = {
  getUser: (): User => loadDb().user,

  listWorkspaces: (): WorkspaceWithRole[] => {
    const db = loadDb();
    return Object.values(db.workspaces).map((w) => w.meta);
  },

  createWorkspace: (name: string): WorkspaceWithRole => {
    const db = loadDb();
    const id = `local-${Date.now().toString(36)}`;
    const now = Date.now();
    const meta: WorkspaceWithRole = {
      id,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || id,
      name,
      kernelMode: "SHARED",
      ownerId: db.user.id,
      createdAt: new Date(now).toISOString(),
      role: "OWNER",
    };
    db.workspaces[id] = {
      meta,
      files: {
        "main.qmd": { content: STARTER_QMD, isDir: false, mtimeMs: now },
      },
      snapshots: {},
      comments: {},
    };
    saveDb(db);
    return meta;
  },

  listFiles: (workspaceId: string): FileTreeItem[] => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (!ws) return [];
    return Object.entries(ws.files)
      .map(([relPath, entry]) => ({
        relPath,
        name: relPath.split("/").pop() ?? relPath,
        isDir: entry.isDir,
        size: entry.content.length,
        mtimeMs: entry.mtimeMs,
      }))
      .sort((a, b) => a.relPath.localeCompare(b.relPath));
  },

  readFile: (workspaceId: string, relPath: string): string => {
    const db = loadDb();
    return db.workspaces[workspaceId]?.files[relPath]?.content ?? "";
  },

  writeFile: (
    workspaceId: string,
    payload: { path: string; content?: string; isDir?: boolean; renameFrom?: string }
  ): void => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (!ws) return;
    if (payload.renameFrom && ws.files[payload.renameFrom]) {
      ws.files[payload.path] = {
        ...ws.files[payload.renameFrom]!,
        mtimeMs: Date.now(),
      };
      delete ws.files[payload.renameFrom];
    } else {
      const existing = ws.files[payload.path];
      ws.files[payload.path] = {
        content: payload.content ?? existing?.content ?? "",
        isDir: Boolean(payload.isDir),
        mtimeMs: Date.now(),
      };
    }
    saveDb(db);
  },

  deleteFile: (workspaceId: string, relPath: string): void => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (!ws) return;
    delete ws.files[relPath];
    saveDb(db);
  },

  listSnapshots: (workspaceId: string, relPath: string): DocumentSnapshotMeta[] => {
    const db = loadDb();
    const list = db.workspaces[workspaceId]?.snapshots[relPath] ?? [];
    return list.toReversed();
  },

  createRevision: async (
    workspaceId: string,
    relPath: string,
    message: string
  ): Promise<DocumentSnapshotMeta> => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    const content = ws?.files[relPath]?.content ?? "";
    const hash = await sha256Hex(content);
    const snap: StoredSnapshot = {
      id: `rev-${Date.now().toString(36)}`,
      relPath,
      sha256Hash: hash,
      message,
      isCheckpoint: true,
      updatedBy: db.user.id,
      updatedByName: db.user.displayName,
      updatedAt: Date.now(),
      content,
    };
    if (ws) {
      ws.snapshots[relPath] = ws.snapshots[relPath] ?? [];
      ws.snapshots[relPath].push(snap);
      saveDb(db);
    }
    return snap;
  },

  getSnapshotDetail: (workspaceId: string, snapshotId: string) => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (!ws) throw new Error("Workspace not found");
    for (const [relPath, snaps] of Object.entries(ws.snapshots)) {
      const found = snaps.find((s) => s.id === snapshotId);
      if (found) {
        const current = ws.files[relPath]?.content ?? "";
        return {
          snapshot: found,
          content: found.content,
          diffAgainstCurrent: computeSimpleDiff(found.content, current),
        };
      }
    }
    throw new Error("Snapshot not found");
  },

  restoreSnapshot: (workspaceId: string, snapshotId: string) => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (!ws) throw new Error("Workspace not found");
    for (const [relPath, snaps] of Object.entries(ws.snapshots)) {
      const found = snaps.find((s) => s.id === snapshotId);
      if (found) {
        ws.files[relPath] = {
          content: found.content,
          isDir: false,
          mtimeMs: Date.now(),
        };
        saveDb(db);
        return {
          restoredPath: relPath,
          content: found.content,
          revisionId: found.id,
        };
      }
    }
    throw new Error("Snapshot not found");
  },

  listComments: (workspaceId: string, relPath: string): CommentThread[] => {
    const db = loadDb();
    return db.workspaces[workspaceId]?.comments[relPath] ?? [];
  },

  createComment: (
    workspaceId: string,
    payload: { path: string; anchorLine: number; anchorQuote: string; body: string }
  ): CommentThread => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    const now = Date.now();
    const thread: CommentThread = {
      id: `thr-${now.toString(36)}`,
      workspaceId,
      relPath: payload.path,
      anchorLine: payload.anchorLine,
      anchorQuote: payload.anchorQuote,
      resolved: false,
      createdBy: db.user.id,
      createdByName: db.user.displayName,
      createdAt: now,
      resolvedAt: null,
      messages: [
        {
          id: `msg-${now.toString(36)}`,
          threadId: `thr-${now.toString(36)}`,
          authorId: db.user.id,
          authorName: db.user.displayName,
          authorColor: db.user.avatarColor,
          body: payload.body,
          createdAt: now,
        },
      ],
    };
    if (ws) {
      const list = ws.comments[payload.path] ?? [];
      list.push(thread);
      ws.comments[payload.path] = list;
      saveDb(db);
    }
    return thread;
  },

  downloadExport: (workspaceId: string, relPath: string, format: ExportFormat): void => {
    const content = localStandaloneApi.readFile(workspaceId, relPath);
    const baseName = (relPath.split("/").pop() ?? "document").replace(/\.[^.]+$/, "");
    let outContent = content;
    let mime = "text/plain;charset=utf-8";
    let ext: string = format;
    if (format === "html") {
      mime = "text/html;charset=utf-8";
      const safeTitle = baseName
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
      outContent = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title></head><body><pre>${content
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</pre></body></html>`;
    } else if (format === "latex") {
      ext = "tex";
    }
    const blob = new Blob([outContent], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  },

  replyComment: (workspaceId: string, threadId: string, body: string): CommentMessage => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    const now = Date.now();
    const msg: CommentMessage = {
      id: `msg-${now.toString(36)}`,
      threadId,
      authorId: db.user.id,
      authorName: db.user.displayName,
      authorColor: db.user.avatarColor,
      body,
      createdAt: now,
    };
    if (ws) {
      for (const threads of Object.values(ws.comments)) {
        const found = threads.find((t) => t.id === threadId);
        if (found) {
          found.messages.push(msg);
          saveDb(db);
          break;
        }
      }
    }
    return msg;
  },

  setCommentResolved: (workspaceId: string, threadId: string, resolved: boolean) => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    const resolvedAt = resolved ? Date.now() : null;
    if (ws) {
      for (const threads of Object.values(ws.comments)) {
        const found = threads.find((t) => t.id === threadId);
        if (found) {
          found.resolved = resolved;
          found.resolvedAt = resolvedAt;
          saveDb(db);
          break;
        }
      }
    }
    return { id: threadId, resolved, resolvedAt };
  },

  deleteComment: (workspaceId: string, threadId: string) => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (ws) {
      for (const [path, threads] of Object.entries(ws.comments)) {
        const next = threads.filter((t) => t.id !== threadId);
        if (next.length !== threads.length) {
          ws.comments[path] = next;
          saveDb(db);
          break;
        }
      }
    }
    return { deleted: threadId };
  },

  buildCommentRebuttal: (workspaceId: string, relPath: string) => {
    const threads = localStandaloneApi.listComments(workspaceId, relPath);
    const openThreads = threads.filter((t) => !t.resolved);
    const resolvedThreads = threads.filter((t) => t.resolved);
    const md: string[] = [
      `# Point-by-Point Reviewer Response — \`${relPath}\``,
      "",
      `Generated: ${new Date().toISOString().slice(0, 10)} · Open: ${openThreads.length} · Resolved: ${resolvedThreads.length}`,
      "",
    ];
    const render = (title: string, list: CommentThread[]) => {
      if (list.length === 0) return;
      md.push(`## ${title}`, "");
      list.forEach((t, idx) => {
        md.push(`### ${idx + 1}. Line ${t.anchorLine} (${t.resolved ? "Resolved" : "Open"})`);
        if (t.anchorQuote) md.push(`> ${t.anchorQuote}`, "");
        t.messages.forEach((m) => md.push(`- **${m.authorName}**: ${m.body}`));
        md.push("");
      });
    };
    render("Open Reviewer Comments", openThreads);
    render("Resolved Reviewer Comments", resolvedThreads);
    return {
      path: relPath,
      openCount: openThreads.length,
      resolvedCount: resolvedThreads.length,
      markdown: md.join("\n"),
    };
  },

  exportCommentsJson: (workspaceId: string, relPath: string) => {
    const threads = localStandaloneApi.listComments(workspaceId, relPath);
    return {
      schemaVersion: 1,
      format: "imladris-comments-v1",
      relPath,
      exportedAt: new Date().toISOString(),
      threads,
    };
  },

  mergeComments: (
    workspaceId: string,
    relPath: string,
    incoming: Array<{
      id?: string;
      anchorLine: number;
      anchorQuote: string;
      resolved?: boolean;
      messages: Array<{ authorName?: string; authorColor?: string; body: string; createdAt?: number }>;
    }>
  ) => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (!ws) return { mergedThreads: 0, mergedMessages: 0, skipped: 0 };
    const existing = ws.comments[relPath] ?? [];
    let mergedThreads = 0;
    let mergedMessages = 0;
    let skipped = 0;
    const now = Date.now();

    for (const item of incoming) {
      const match = item.id ? existing.find((e) => e.id === item.id) : undefined;
      if (match) {
        const bodies = new Set(match.messages.map((m) => m.body.trim()));
        let added = false;
        for (const msg of item.messages) {
          const clean = msg.body.trim();
          if (!clean || bodies.has(clean)) continue;
          match.messages.push({
            id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            threadId: match.id,
            authorId: db.user.id,
            authorName: msg.authorName || db.user.displayName,
            authorColor: msg.authorColor || db.user.avatarColor,
            body: clean,
            createdAt: msg.createdAt ?? now,
          });
          bodies.add(clean);
          mergedMessages++;
          added = true;
        }
        if (!added) skipped++;
      } else {
        const tid = item.id || `thr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        existing.push({
          id: tid,
          workspaceId,
          relPath,
          anchorLine: item.anchorLine,
          anchorQuote: item.anchorQuote,
          resolved: Boolean(item.resolved),
          createdBy: db.user.id,
          createdByName: db.user.displayName,
          createdAt: now,
          resolvedAt: item.resolved ? now : null,
          messages: item.messages.map((m, idx) => ({
            id: `msg-${now.toString(36)}-${idx}`,
            threadId: tid,
            authorId: db.user.id,
            authorName: m.authorName || db.user.displayName,
            authorColor: m.authorColor || db.user.avatarColor,
            body: m.body,
            createdAt: m.createdAt ?? now,
          })),
        });
        mergedThreads++;
        mergedMessages += item.messages.length;
      }
    }
    ws.comments[relPath] = existing;
    saveDb(db);
    return { mergedThreads, mergedMessages, skipped };
  },

  // --- DataGrid standalone parser ---
  getDataGrid: (
    workspaceId: string,
    relPath: string,
    opts: DataGridOptions
  ): DataGridPage => {
    const content = localStandaloneApi.readFile(workspaceId, relPath);
    return parseTabularData(content, relPath, opts);
  },

  // --- Qualitative Analysis standalone store ---
  qualListCodes: (workspaceId: string): QualCode[] => {
    const db = loadDb();
    return db.workspaces[workspaceId]?.qualCodes ?? [];
  },

  qualCreateCode: (workspaceId: string, code: QualCode): QualCode => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (ws) {
      ws.qualCodes = ws.qualCodes ?? [];
      ws.qualCodes = ws.qualCodes.filter((c) => c.id !== code.id);
      ws.qualCodes.push(code);
      ws.qualAudit = ws.qualAudit ?? [];
      ws.qualAudit.unshift({
        id: `aud-${Date.now().toString(36)}`,
        timestampUtc: new Date().toISOString(),
        userId: db.user.displayName,
        action: "CREATE_CODE",
        targetTable: "qual_codes",
        targetId: code.id,
        newJson: JSON.stringify(code),
        rationale: "Created in Browser Standalone Mode",
      });
      saveDb(db);
    }
    return code;
  },

  qualDeleteCode: (workspaceId: string, codeId: string): { deleted: string } => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    if (ws) {
      ws.qualCodes = (ws.qualCodes ?? []).filter((c) => c.id !== codeId);
      ws.qualAudit = ws.qualAudit ?? [];
      ws.qualAudit.unshift({
        id: `aud-${Date.now().toString(36)}`,
        timestampUtc: new Date().toISOString(),
        userId: db.user.displayName,
        action: "DELETE_CODE",
        targetTable: "qual_codes",
        targetId: codeId,
        rationale: "Deleted in Browser Standalone Mode",
      });
      saveDb(db);
    }
    return { deleted: codeId };
  },

  qualSyncSpans: (workspaceId: string, relPath: string, content: string) => {
    const db = loadDb();
    const ws = db.workspaces[workspaceId];
    const parsed = parseQualSpans(content, relPath).map((sp) => ({
      ...sp,
      coderId: sp.coderId || db.user.displayName,
    }));
    const sdvHash = computeSdvHashSync(content);
    if (ws) {
      const others = (ws.qualSegments ?? []).filter((s) => s.docPath !== relPath);
      ws.qualSegments = [...others, ...parsed];
      ws.qualAudit = ws.qualAudit ?? [];
      ws.qualAudit.unshift({
        id: `aud-${Date.now().toString(36)}`,
        timestampUtc: new Date().toISOString(),
        userId: db.user.displayName,
        action: "SYNC_SPANS",
        targetTable: "qual_segments",
        targetId: relPath,
        rationale: `Synced ${parsed.length} spans · SDV ${sdvHash.slice(0, 12)}`,
      });
      saveDb(db);
    }
    return { segments: parsed, syncedCount: parsed.length, sdvHash };
  },

  qualListSegments: (workspaceId: string): QualSegment[] => {
    const db = loadDb();
    return db.workspaces[workspaceId]?.qualSegments ?? [];
  },

  qualGetBiostats: (workspaceId: string): QualBiostatReport => {
    return computeQualBiostats(localStandaloneApi.qualListSegments(workspaceId));
  },

  qualGetNetwork: (
    workspaceId: string,
    mode: "cooccurrence" | "bipartite" = "cooccurrence"
  ): QualGraph => {
    return buildQualNetwork(
      localStandaloneApi.qualListCodes(workspaceId),
      localStandaloneApi.qualListSegments(workspaceId),
      mode
    );
  },

  qualGetAudit: (workspaceId: string): QualAuditEntry[] => {
    const db = loadDb();
    return db.workspaces[workspaceId]?.qualAudit ?? [];
  },
};
