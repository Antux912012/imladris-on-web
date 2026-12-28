// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import {
  auditEvents,
  commentMessages,
  commentThreads,
  users,
} from "../db/schema.js";
import { requireWorkspacePermission } from "../auth/rbac.js";
import type { WorkspaceEventBus } from "../ws/events.js";
import { PathTraversalError, resolveSafeWorkspacePath } from "./files.js";

const CreateThreadBody = z.object({
  path: z.string().min(1).max(512),
  anchorLine: z.number().int().min(1).default(1),
  anchorQuote: z.string().max(400).default(""),
  body: z.string().min(1).max(4000),
});

const ReplyBody = z.object({
  body: z.string().min(1).max(4000),
});

const PatchThreadBody = z.object({
  resolved: z.boolean(),
});

const MergeCommentsBody = z.object({
  path: z.string().min(1).max(512),
  threads: z
    .array(
      z.object({
        id: z.string().min(1).max(128).optional(),
        anchorLine: z.number().int().min(1).default(1),
        anchorQuote: z.string().max(400).default(""),
        resolved: z.boolean().default(false),
        messages: z
          .array(
            z.object({
              id: z.string().min(1).max(128).optional(),
              authorName: z.string().max(120).optional(),
              body: z.string().min(1).max(4000),
              createdAt: z.number().int().optional(),
            })
          )
          .min(1),
      })
    )
    .max(500),
});

async function loadEnrichedThreads(
  db: AppDb,
  workspaceId: string,
  normalizedRel: string
) {
  const threads = await db
    .select({
      id: commentThreads.id,
      workspaceId: commentThreads.workspaceId,
      relPath: commentThreads.relPath,
      anchorLine: commentThreads.anchorLine,
      anchorQuote: commentThreads.anchorQuote,
      resolved: commentThreads.resolved,
      createdBy: commentThreads.createdBy,
      createdByName: users.displayName,
      createdAt: commentThreads.createdAt,
      resolvedAt: commentThreads.resolvedAt,
    })
    .from(commentThreads)
    .leftJoin(users, eq(commentThreads.createdBy, users.id))
    .where(
      and(
        eq(commentThreads.workspaceId, workspaceId),
        eq(commentThreads.relPath, normalizedRel)
      )
    )
    .orderBy(asc(commentThreads.anchorLine), desc(commentThreads.createdAt));

  const threadIds = threads.map((t) => t.id);
  const allMessages =
    threadIds.length > 0
      ? await db
          .select({
            id: commentMessages.id,
            threadId: commentMessages.threadId,
            authorId: commentMessages.authorId,
            authorName: users.displayName,
            authorColor: users.avatarColor,
            body: commentMessages.body,
            createdAt: commentMessages.createdAt,
          })
          .from(commentMessages)
          .leftJoin(users, eq(commentMessages.authorId, users.id))
          .where(inArray(commentMessages.threadId, threadIds))
          .orderBy(asc(commentMessages.createdAt))
      : [];

  const byThread = new Map<string, typeof allMessages>();
  for (const m of allMessages) {
    const list = byThread.get(m.threadId);
    if (list) list.push(m);
    else byThread.set(m.threadId, [m]);
  }

  return threads.map((t) => ({
    ...t,
    createdByName: t.createdByName ?? "Unknown",
    messages: (byThread.get(t.id) ?? []).map((m) => ({
      ...m,
      authorName: m.authorName ?? "Unknown",
      authorColor: m.authorColor ?? "#3584e4",
    })),
  }));
}

export async function registerCommentRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig,
  bus: WorkspaceEventBus
): Promise<void> {
  app.get("/api/workspaces/:id/comments", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as { path?: string };
    if (!query.path) {
      return reply.code(400).send({ error: "Missing path query parameter" });
    }

    try {
      const { normalizedRel } = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        query.path
      );

      const enriched = await loadEnrichedThreads(db, id, normalizedRel);
      return reply.send({ threads: enriched });
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(400).send({ error: "Invalid comment path" });
    }
  });

  app.get("/api/workspaces/:id/comments/rebuttal", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as { path?: string };
    if (!query.path) {
      return reply.code(400).send({ error: "Missing path query parameter" });
    }

    try {
      const { normalizedRel } = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        query.path
      );
      const threads = await loadEnrichedThreads(db, id, normalizedRel);
      const openThreads = threads.filter((t) => !t.resolved);
      const resolvedThreads = threads.filter((t) => t.resolved);

      const md: string[] = [
        `# Point-by-Point Reviewer Response — \`${normalizedRel}\``,
        "",
        `Generated: ${new Date().toISOString().slice(0, 10)} · Open: ${openThreads.length} · Resolved: ${resolvedThreads.length}`,
        "",
      ];

      const renderSection = (title: string, list: typeof threads) => {
        if (list.length === 0) return;
        md.push(`## ${title}`, "");
        list.forEach((t, idx) => {
          md.push(`### ${idx + 1}. Line ${t.anchorLine} (${t.resolved ? "Resolved" : "Open"})`);
          if (t.anchorQuote) {
            md.push(`> ${t.anchorQuote.replace(/\r?\n/g, "\n> ")}`, "");
          }
          for (const m of t.messages) {
            md.push(`- **${m.authorName}**: ${m.body}`);
          }
          md.push("");
        });
      };

      renderSection("Open Reviewer Comments", openThreads);
      renderSection("Resolved Reviewer Comments", resolvedThreads);
      if (threads.length === 0) {
        md.push("_No reviewer comment threads recorded for this document._", "");
      }

      return reply.send({
        path: normalizedRel,
        openCount: openThreads.length,
        resolvedCount: resolvedThreads.length,
        markdown: md.join("\n"),
      });
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(400).send({ error: "Invalid comment path" });
    }
  });

  app.get("/api/workspaces/:id/comments/export", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as { path?: string };
    if (!query.path) {
      return reply.code(400).send({ error: "Missing path query parameter" });
    }

    try {
      const { normalizedRel } = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        query.path
      );
      const threads = await loadEnrichedThreads(db, id, normalizedRel);
      return reply.send({
        schemaVersion: 1,
        format: "imladris-comments-v1",
        relPath: normalizedRel,
        exportedAt: new Date().toISOString(),
        threads: threads.map((t) => ({
          id: t.id,
          anchorLine: t.anchorLine,
          anchorQuote: t.anchorQuote,
          resolved: Boolean(t.resolved),
          createdByName: t.createdByName,
          createdAt: t.createdAt,
          resolvedAt: t.resolvedAt,
          messages: t.messages.map((m) => ({
            id: m.id,
            authorName: m.authorName,
            authorColor: m.authorColor,
            body: m.body,
            createdAt: m.createdAt,
          })),
        })),
      });
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(400).send({ error: "Invalid comment path" });
    }
  });

  app.post("/api/workspaces/:id/comments/merge", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "comment");
    if (!auth) return;

    const parsed = MergeCommentsBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid comments merge payload" });
    }

    try {
      const { normalizedRel } = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        parsed.data.path
      );

      const existing = await loadEnrichedThreads(db, id, normalizedRel);
      const existingById = new Map(existing.map((t) => [t.id, t]));
      const existingFingerprints = new Set(
        existing.map(
          (t) =>
            `${t.anchorLine}|${t.anchorQuote.trim()}|${t.messages[0]?.body.trim() ?? ""}`
        )
      );

      let mergedThreads = 0;
      let mergedMessages = 0;
      let skipped = 0;
      const now = Date.now();

      const formatMergedBody = (
        rawBody: string,
        authorName?: string
      ): string => {
        const cleanBody = rawBody.trim();
        const cleanAuthor = authorName?.trim();
        if (
          !cleanAuthor ||
          cleanAuthor === auth.user.displayName ||
          cleanBody.startsWith(`**[${cleanAuthor}]** `)
        ) {
          return cleanBody;
        }
        return `**[${cleanAuthor}]** ${cleanBody}`;
      };

      const messageDedupKey = (
        body: string,
        authorName?: string,
        createdAt?: number
      ): string => `${authorName?.trim() ?? ""}|${createdAt ?? ""}|${body.trim()}`;

      for (const incoming of parsed.data.threads) {
        const firstBody = incoming.messages[0]?.body.trim() ?? "";
        const fp = `${incoming.anchorLine}|${incoming.anchorQuote.trim()}|${firstBody}`;
        const existingMatch = incoming.id ? existingById.get(incoming.id) : undefined;

        if (existingMatch) {
          // Append any new messages not already present in this thread
          const existingIds = new Set(existingMatch.messages.map((m) => m.id));
          const existingKeys = new Set(
            existingMatch.messages.flatMap((m) => [
              messageDedupKey(m.body, m.authorName, m.createdAt),
              messageDedupKey(m.body, auth.user.displayName, m.createdAt),
            ])
          );
          let addedAny = false;
          for (const msg of incoming.messages) {
            const cleanBody = msg.body.trim();
            if (!cleanBody) continue;
            if (msg.id && existingIds.has(msg.id)) continue;

            const persistedBody = formatMergedBody(cleanBody, msg.authorName);
            const rawKey = messageDedupKey(cleanBody, msg.authorName, msg.createdAt);
            const formattedKey = messageDedupKey(
              persistedBody,
              msg.authorName,
              msg.createdAt
            );
            const storedAuthorKey = messageDedupKey(
              persistedBody,
              auth.user.displayName,
              msg.createdAt
            );
            if (
              existingKeys.has(rawKey) ||
              existingKeys.has(formattedKey) ||
              existingKeys.has(storedAuthorKey)
            ) {
              continue;
            }

            let messageId: string = crypto.randomUUID();
            if (msg.id) {
              const [collision] = await db
                .select({ id: commentMessages.id })
                .from(commentMessages)
                .where(eq(commentMessages.id, msg.id))
                .limit(1);
              if (!collision) messageId = msg.id;
            }

            await db.insert(commentMessages).values({
              id: messageId,
              threadId: existingMatch.id,
              authorId: auth.user.id,
              body: persistedBody,
              createdAt: msg.createdAt ?? now,
            });
            existingIds.add(messageId);
            existingKeys.add(rawKey);
            existingKeys.add(formattedKey);
            existingKeys.add(storedAuthorKey);
            mergedMessages++;
            addedAny = true;
          }
          if (!addedAny) skipped++;
          continue;
        }

        if (existingFingerprints.has(fp)) {
          skipped++;
          continue;
        }

        // Create new thread (avoid primary key collision with another workspace)
        let threadId: string = crypto.randomUUID();
        if (incoming.id) {
          const [collision] = await db
            .select({ id: commentThreads.id })
            .from(commentThreads)
            .where(eq(commentThreads.id, incoming.id))
            .limit(1);
          if (!collision) threadId = incoming.id;
        }

        await db.insert(commentThreads).values({
          id: threadId,
          workspaceId: id,
          relPath: normalizedRel,
          anchorLine: incoming.anchorLine,
          anchorQuote: incoming.anchorQuote.trim(),
          resolved: incoming.resolved,
          createdBy: auth.user.id,
          createdAt: now,
          resolvedAt: incoming.resolved ? now : null,
        });

        for (const msg of incoming.messages) {
          let messageId: string = crypto.randomUUID();
          if (msg.id) {
            const [collision] = await db
              .select({ id: commentMessages.id })
              .from(commentMessages)
              .where(eq(commentMessages.id, msg.id))
              .limit(1);
            if (!collision) messageId = msg.id;
          }
          await db.insert(commentMessages).values({
            id: messageId,
            threadId,
            authorId: auth.user.id,
            body: formatMergedBody(msg.body, msg.authorName),
            createdAt: msg.createdAt ?? now,
          });
          mergedMessages++;
        }

        existingFingerprints.add(fp);
        mergedThreads++;
      }

      if (mergedThreads > 0 || mergedMessages > 0) {
        bus.publish(id, {
          type: "comment_added",
          payload: { relPath: normalizedRel, mergedThreads, mergedMessages },
        });
      }

      return reply.send({ mergedThreads, mergedMessages, skipped });
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(500).send({ error: "Failed to merge review comments" });
    }
  });

  app.post("/api/workspaces/:id/comments", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "comment");
    if (!auth) return;

    const parsed = CreateThreadBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid comment payload" });
    }

    try {
      const { normalizedRel } = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        parsed.data.path
      );
      const now = Date.now();
      const threadId = crypto.randomUUID();
      const msgId = crypto.randomUUID();

      await db.insert(commentThreads).values({
        id: threadId,
        workspaceId: id,
        relPath: normalizedRel,
        anchorLine: parsed.data.anchorLine,
        anchorQuote: parsed.data.anchorQuote.trim(),
        resolved: false,
        createdBy: auth.user.id,
        createdAt: now,
        resolvedAt: null,
      });

      await db.insert(commentMessages).values({
        id: msgId,
        threadId,
        authorId: auth.user.id,
        body: parsed.data.body.trim(),
        createdAt: now,
      });

      await db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        workspaceId: id,
        userId: auth.user.id,
        action: "comment_created",
        targetPath: normalizedRel,
        payloadJson: JSON.stringify({ threadId, anchorLine: parsed.data.anchorLine }),
        createdAt: now,
      });

      const thread = {
        id: threadId,
        workspaceId: id,
        relPath: normalizedRel,
        anchorLine: parsed.data.anchorLine,
        anchorQuote: parsed.data.anchorQuote.trim(),
        resolved: false,
        createdBy: auth.user.id,
        createdByName: auth.user.displayName,
        createdAt: now,
        resolvedAt: null,
        messages: [
          {
            id: msgId,
            threadId,
            authorId: auth.user.id,
            authorName: auth.user.displayName,
            authorColor: auth.user.avatarColor,
            body: parsed.data.body.trim(),
            createdAt: now,
          },
        ],
      };

      bus.publish(id, { type: "comment_added", payload: { relPath: normalizedRel, threadId } });
      return reply.code(201).send({ thread });
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(500).send({ error: "Failed to create comment" });
    }
  });

  app.post("/api/workspaces/:id/comments/:threadId/reply", async (req, reply) => {
    const { id, threadId } = req.params as { id: string; threadId: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "comment");
    if (!auth) return;

    const parsed = ReplyBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid reply payload" });
    }

    const [thread] = await db
      .select()
      .from(commentThreads)
      .where(and(eq(commentThreads.id, threadId), eq(commentThreads.workspaceId, id)))
      .limit(1);

    if (!thread) {
      return reply.code(404).send({ error: "Comment thread not found" });
    }

    const now = Date.now();
    const msgId = crypto.randomUUID();
    await db.insert(commentMessages).values({
      id: msgId,
      threadId,
      authorId: auth.user.id,
      body: parsed.data.body.trim(),
      createdAt: now,
    });

    bus.publish(id, { type: "comment_added", payload: { relPath: thread.relPath, threadId } });
    return reply.code(201).send({
      message: {
        id: msgId,
        threadId,
        authorId: auth.user.id,
        authorName: auth.user.displayName,
        authorColor: auth.user.avatarColor,
        body: parsed.data.body.trim(),
        createdAt: now,
      },
    });
  });

  app.patch("/api/workspaces/:id/comments/:threadId", async (req, reply) => {
    const { id, threadId } = req.params as { id: string; threadId: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "comment");
    if (!auth) return;

    const parsed = PatchThreadBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid comment update payload" });
    }

    const [thread] = await db
      .select()
      .from(commentThreads)
      .where(and(eq(commentThreads.id, threadId), eq(commentThreads.workspaceId, id)))
      .limit(1);

    if (!thread) {
      return reply.code(404).send({ error: "Comment thread not found" });
    }

    const resolvedAt = parsed.data.resolved ? Date.now() : null;
    await db
      .update(commentThreads)
      .set({ resolved: parsed.data.resolved, resolvedAt })
      .where(eq(commentThreads.id, threadId));

    bus.publish(id, {
      type: "comment_resolved",
      payload: { relPath: thread.relPath, threadId, resolved: parsed.data.resolved },
    });
    return reply.send({ id: threadId, resolved: parsed.data.resolved, resolvedAt });
  });

  app.delete("/api/workspaces/:id/comments/:threadId", async (req, reply) => {
    const { id, threadId } = req.params as { id: string; threadId: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "comment");
    if (!auth) return;

    const [thread] = await db
      .select()
      .from(commentThreads)
      .where(and(eq(commentThreads.id, threadId), eq(commentThreads.workspaceId, id)))
      .limit(1);

    if (!thread) {
      return reply.code(404).send({ error: "Comment thread not found" });
    }

    if (thread.createdBy !== auth.user.id && auth.role !== "OWNER") {
      return reply.code(403).send({ error: "Only thread author or workspace owner can delete" });
    }

    await db.delete(commentThreads).where(eq(commentThreads.id, threadId));
    bus.publish(id, { type: "comment_resolved", payload: { relPath: thread.relPath, threadId } });
    return reply.send({ deleted: threadId });
  });
}
