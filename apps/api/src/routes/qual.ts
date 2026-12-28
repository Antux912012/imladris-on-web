// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  buildQualNetwork,
  computeQualBiostats,
  computeSdvHashSync,
  exportEvidenceMatrix,
  parseFromCx2,
  parseFromGraphML,
  parseQualSpans,
  serializeToCx2,
  serializeToGraphML,
  type QualAuditEntry,
  type QualCode,
  type QualSegment,
} from "@imladris/shared";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { qualAuditLog, qualCodes, qualSegments } from "../db/schema.js";
import { requireWorkspacePermission, type AuthenticatedUser } from "../auth/rbac.js";
import { PathTraversalError, resolveSafeWorkspacePath } from "./files.js";

const CreateCodeBody = z.object({
  id: z.string().min(1).max(120).optional(),
  label: z.string().min(1).max(200),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#88C0D0"),
  domain: z.string().min(1).max(80).default("general"),
  parentId: z.string().max(120).nullable().optional(),
  description: z.string().max(1000).default(""),
  rationale: z.string().max(500).optional(),
});

const PatchCodeBody = z.object({
  label: z.string().min(1).max(200).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  domain: z.string().min(1).max(80).optional(),
  parentId: z.string().max(120).nullable().optional(),
  description: z.string().max(1000).optional(),
  rationale: z.string().max(500).optional(),
});

const SyncBody = z.object({
  path: z.string().min(1).max(512),
  content: z.string(),
  blinded: z.boolean().optional(),
  rationale: z.string().max(500).optional(),
});

const ImportNetworkBody = z.object({
  format: z.enum(["cx2", "graphml"]),
  data: z.string().min(1),
});

function matchesUserCoder(coderId: string, user: AuthenticatedUser): boolean {
  const c = coderId.trim().toLowerCase();
  if (!c) return false;
  return (
    c === user.id.toLowerCase() ||
    c === user.email.toLowerCase() ||
    c === user.displayName.toLowerCase()
  );
}

async function appendQualAudit(
  db: AppDb,
  params: {
    workspaceId: string;
    userId: string;
    action: string;
    targetTable: string;
    targetId: string;
    previousObj?: unknown;
    newObj?: unknown;
    rationale?: string | null;
  }
): Promise<QualAuditEntry> {
  const now = Date.now();
  const entry: QualAuditEntry = {
    id: crypto.randomUUID(),
    timestampUtc: new Date(now).toISOString(),
    userId: params.userId,
    action: params.action,
    targetTable: params.targetTable,
    targetId: params.targetId,
    previousJson:
      params.previousObj !== undefined ? JSON.stringify(params.previousObj) : null,
    newJson: params.newObj !== undefined ? JSON.stringify(params.newObj) : null,
    rationale: params.rationale ?? null,
  };
  await db.insert(qualAuditLog).values({
    id: entry.id,
    workspaceId: params.workspaceId,
    timestampUtc: entry.timestampUtc,
    userId: entry.userId,
    action: entry.action,
    targetTable: entry.targetTable,
    targetId: entry.targetId,
    previousJson: entry.previousJson ?? null,
    newJson: entry.newJson ?? null,
    rationale: entry.rationale ?? null,
    createdAt: now,
  });
  return entry;
}

function rowToQualSegment(row: typeof qualSegments.$inferSelect): QualSegment {
  return {
    id: row.id,
    docPath: row.docPath,
    lineStart: row.lineStart,
    lineEnd: row.lineEnd,
    excerpt: row.excerpt,
    codeId: row.codeId,
    domain: row.domain,
    coderId: row.coderId,
    valence: row.valence,
    entityId: row.entityId,
    confidence: row.confidence,
    citationKey: row.citationKey,
    sourceUri: row.sourceUri,
    sdvHash: row.sdvHash,
    createdUtc: new Date(row.createdAt).toISOString(),
  };
}

function rowToQualCode(row: typeof qualCodes.$inferSelect): QualCode {
  const prefix = `${row.workspaceId}::`;
  return {
    id: row.id.startsWith(prefix) ? row.id.slice(prefix.length) : row.id,
    label: row.label,
    color: row.color,
    domain: row.domain,
    parentId: row.parentId,
    description: row.description,
  };
}

export async function registerQualRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  app.get("/api/workspaces/:id/qual/codes", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const rows = await db
      .select()
      .from(qualCodes)
      .where(eq(qualCodes.workspaceId, id))
      .orderBy(asc(qualCodes.createdAt));

    return reply.send({ codes: rows.map(rowToQualCode) });
  });

  app.post("/api/workspaces/:id/qual/codes", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "edit");
    if (!auth) return;

    const parsed = CreateCodeBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid qual code payload" });
    }

    const codeId =
      parsed.data.id?.trim() ||
      parsed.data.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "") ||
      `code_${crypto.randomBytes(4).toString("hex")}`;

    const scopedDbId = `${id}::${codeId}`;
    const [existing] = await db
      .select()
      .from(qualCodes)
      .where(eq(qualCodes.id, scopedDbId))
      .limit(1);
    if (existing) {
      return reply.code(409).send({ error: "Code with this ID already exists" });
    }

    const now = Date.now();
    await db.insert(qualCodes).values({
      id: scopedDbId,
      workspaceId: id,
      label: parsed.data.label.trim(),
      color: parsed.data.color,
      domain: parsed.data.domain,
      parentId: parsed.data.parentId ?? null,
      description: parsed.data.description,
      createdBy: auth.user.id,
      createdAt: now,
    });

    const code: QualCode = {
      id: codeId,
      label: parsed.data.label.trim(),
      color: parsed.data.color,
      domain: parsed.data.domain,
      parentId: parsed.data.parentId ?? null,
      description: parsed.data.description,
    };

    await appendQualAudit(db, {
      workspaceId: id,
      userId: auth.user.id,
      action: "CREATE_CODE",
      targetTable: "qual_codes",
      targetId: codeId,
      newObj: code,
      rationale: parsed.data.rationale,
    });

    return reply.code(201).send({ code });
  });

  app.patch("/api/workspaces/:id/qual/codes/:codeId", async (req, reply) => {
    const { id, codeId } = req.params as { id: string; codeId: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "edit");
    if (!auth) return;

    const parsed = PatchCodeBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid code update payload" });
    }

    const scopedDbId = codeId.includes("::") ? codeId : `${id}::${codeId}`;
    const [existing] = await db
      .select()
      .from(qualCodes)
      .where(and(eq(qualCodes.id, scopedDbId), eq(qualCodes.workspaceId, id)))
      .limit(1);

    if (!existing) {
      return reply.code(404).send({ error: "Qual code not found" });
    }

    const updatedValues = {
      label: parsed.data.label?.trim() ?? existing.label,
      color: parsed.data.color ?? existing.color,
      domain: parsed.data.domain ?? existing.domain,
      parentId:
        parsed.data.parentId !== undefined ? parsed.data.parentId : existing.parentId,
      description: parsed.data.description ?? existing.description,
    };

    await db
      .update(qualCodes)
      .set(updatedValues)
      .where(eq(qualCodes.id, scopedDbId));

    const publicId = scopedDbId.startsWith(`${id}::`)
      ? scopedDbId.slice(id.length + 2)
      : scopedDbId;
    const updated: QualCode = { id: publicId, ...updatedValues };

    await appendQualAudit(db, {
      workspaceId: id,
      userId: auth.user.id,
      action: "UPDATE_CODE",
      targetTable: "qual_codes",
      targetId: publicId,
      previousObj: { ...rowToQualCode(existing), id: publicId },
      newObj: updated,
      rationale: parsed.data.rationale,
    });

    return reply.send({ code: updated });
  });

  app.delete("/api/workspaces/:id/qual/codes/:codeId", async (req, reply) => {
    const { id, codeId } = req.params as { id: string; codeId: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "edit");
    if (!auth) return;

    const scopedDbId = codeId.includes("::") ? codeId : `${id}::${codeId}`;
    const [existing] = await db
      .select()
      .from(qualCodes)
      .where(and(eq(qualCodes.id, scopedDbId), eq(qualCodes.workspaceId, id)))
      .limit(1);

    if (!existing) {
      return reply.code(404).send({ error: "Qual code not found" });
    }

    const publicId = scopedDbId.startsWith(`${id}::`)
      ? scopedDbId.slice(id.length + 2)
      : scopedDbId;

    const [referencingSegment] = await db
      .select({ id: qualSegments.id })
      .from(qualSegments)
      .where(and(eq(qualSegments.workspaceId, id), eq(qualSegments.codeId, publicId)))
      .limit(1);
    if (referencingSegment) {
      return reply.code(409).send({
        error: "Cannot delete code while it is referenced by existing coded segments",
      });
    }

    const [childCode] = await db
      .select({ id: qualCodes.id })
      .from(qualCodes)
      .where(and(eq(qualCodes.workspaceId, id), eq(qualCodes.parentId, publicId)))
      .limit(1);
    if (childCode) {
      return reply.code(409).send({
        error: "Cannot delete code while child codes reference it as parent",
      });
    }

    await db.delete(qualCodes).where(eq(qualCodes.id, scopedDbId));

    await appendQualAudit(db, {
      workspaceId: id,
      userId: auth.user.id,
      action: "DELETE_CODE",
      targetTable: "qual_codes",
      targetId: publicId,
      previousObj: { ...rowToQualCode(existing), id: publicId },
    });

    return reply.send({ deleted: publicId });
  });

  app.post("/api/workspaces/:id/qual/sync", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "edit");
    if (!auth) return;

    const parsed = SyncBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid qual sync payload" });
    }

    let normalizedRel: string;
    try {
      normalizedRel = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        parsed.data.path
      ).normalizedRel;
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(400).send({ error: "Invalid document path" });
    }

    const sdvHash = computeSdvHashSync(parsed.data.content);
    const parsedSpans = parseQualSpans(parsed.data.content, normalizedRel).map((sp) => ({
      ...sp,
      coderId: sp.coderId || auth.user.id,
    }));

    const existingRows = await db
      .select()
      .from(qualSegments)
      .where(
        and(
          eq(qualSegments.workspaceId, id),
          eq(qualSegments.docPath, normalizedRel)
        )
      );

    const existingCreatedAtBySpanId = new Map<string, number>();
    const rowPrefix = `${id}::${normalizedRel}::`;
    for (const row of existingRows) {
      if (row.id.startsWith(rowPrefix)) {
        const rest = row.id.slice(rowPrefix.length);
        const lastSep = rest.lastIndexOf("::");
        const spanId = lastSep >= 0 ? rest.slice(0, lastSep) : rest;
        if (!existingCreatedAtBySpanId.has(spanId)) {
          existingCreatedAtBySpanId.set(spanId, row.createdAt);
        }
      }
    }

    if (parsed.data.blinded) {
      // Blinded sync: only replace spans owned by the active coder
      for (const row of existingRows) {
        if (matchesUserCoder(row.coderId, auth.user)) {
          await db.delete(qualSegments).where(eq(qualSegments.id, row.id));
        }
      }
    } else {
      await db
        .delete(qualSegments)
        .where(
          and(
            eq(qualSegments.workspaceId, id),
            eq(qualSegments.docPath, normalizedRel)
          )
        );
    }

    const now = Date.now();
    const toInsert = parsed.data.blinded
      ? parsedSpans.filter((sp) => matchesUserCoder(sp.coderId, auth.user))
      : parsedSpans;

    const storedSegments: QualSegment[] = [];
    for (let i = 0; i < toInsert.length; i++) {
      const sp = toInsert[i]!;
      const createdAt = existingCreatedAtBySpanId.get(sp.id) ?? now;
      const dbId = `${id}::${normalizedRel}::${sp.id}::${i}`;
      await db.insert(qualSegments).values({
        id: dbId,
        workspaceId: id,
        docPath: normalizedRel,
        lineStart: sp.lineStart,
        lineEnd: sp.lineEnd,
        excerpt: sp.excerpt,
        codeId: sp.codeId,
        domain: sp.domain || "general",
        coderId: sp.coderId,
        valence: sp.valence ?? "",
        entityId: sp.entityId ?? null,
        confidence: sp.confidence ?? null,
        citationKey: sp.citationKey ?? null,
        sourceUri: sp.sourceUri ?? null,
        sdvHash: sp.sdvHash,
        createdAt,
      });
      storedSegments.push({ ...sp, id: sp.id, createdUtc: new Date(createdAt).toISOString() });
    }

    const auditEntry = await appendQualAudit(db, {
      workspaceId: id,
      userId: auth.user.id,
      action: parsed.data.blinded ? "SYNC_SPANS_BLINDED" : "SYNC_SPANS",
      targetTable: "qual_segments",
      targetId: normalizedRel,
      previousObj: { count: existingRows.length },
      newObj: { count: storedSegments.length, sdvHash },
      rationale: parsed.data.rationale,
    });

    return reply.send({ segments: storedSegments, sdvHash, auditEntry });
  });

  app.get("/api/workspaces/:id/qual/segments", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as { path?: string; blinded?: string };
    let normalizedRel: string | undefined;
    if (query.path) {
      try {
        normalizedRel = resolveSafeWorkspacePath(
          config.workspacesRoot,
          id,
          query.path
        ).normalizedRel;
      } catch (err) {
        if (err instanceof PathTraversalError) {
          return reply.code(400).send({ error: err.message });
        }
        return reply.code(400).send({ error: "Invalid path query" });
      }
    }

    const rows = normalizedRel
      ? await db
          .select()
          .from(qualSegments)
          .where(
            and(
              eq(qualSegments.workspaceId, id),
              eq(qualSegments.docPath, normalizedRel)
            )
          )
          .orderBy(asc(qualSegments.lineStart))
      : await db
          .select()
          .from(qualSegments)
          .where(eq(qualSegments.workspaceId, id))
          .orderBy(asc(qualSegments.docPath), asc(qualSegments.lineStart));

    let segments = rows.map(rowToQualSegment);
    if (query.blinded === "1" || query.blinded === "true") {
      segments = segments.filter((sp) => matchesUserCoder(sp.coderId, auth.user));
    }

    return reply.send({ segments });
  });

  app.get("/api/workspaces/:id/qual/biostats", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as { blinded?: string };
    const rows = await db
      .select()
      .from(qualSegments)
      .where(eq(qualSegments.workspaceId, id))
      .orderBy(asc(qualSegments.docPath), asc(qualSegments.lineStart));

    let segments = rows.map(rowToQualSegment);
    if (query.blinded === "1" || query.blinded === "true") {
      segments = segments.filter((sp) => matchesUserCoder(sp.coderId, auth.user));
    }
    const report = computeQualBiostats(segments);
    return reply.send({ report });
  });

  app.get("/api/workspaces/:id/qual/evidence", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as { format?: string; blinded?: string };
    const fmt =
      query.format === "json" ||
      query.format === "csv" ||
      query.format === "tsv" ||
      query.format === "qmd"
        ? query.format
        : "json";

    const rows = await db
      .select()
      .from(qualSegments)
      .where(eq(qualSegments.workspaceId, id))
      .orderBy(asc(qualSegments.docPath), asc(qualSegments.lineStart));

    let segments = rows.map(rowToQualSegment);
    if (query.blinded === "1" || query.blinded === "true") {
      segments = segments.filter((sp) => matchesUserCoder(sp.coderId, auth.user));
    }
    const exported = exportEvidenceMatrix(segments, fmt);
    const evidenceRows = segments.map((s) => ({
      spanId: s.id,
      docPath: s.docPath,
      lineStart: s.lineStart,
      lineEnd: s.lineEnd,
      codeId: s.codeId,
      coderId: s.coderId,
      domain: s.domain,
      valence: s.valence ?? "",
      entityId: s.entityId ?? "",
      excerpt: s.excerpt,
      sdvHash: s.sdvHash,
    }));

    return reply.send({ rows: evidenceRows, exported });
  });

  app.get("/api/workspaces/:id/qual/network", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as { mode?: string; format?: string; blinded?: string };
    const mode = query.mode === "bipartite" ? "bipartite" : "cooccurrence";
    const format =
      query.format === "cx2" || query.format === "graphml" ? query.format : "json";

    const [codeRows, segRows] = await Promise.all([
      db.select().from(qualCodes).where(eq(qualCodes.workspaceId, id)),
      db.select().from(qualSegments).where(eq(qualSegments.workspaceId, id)),
    ]);

    const codes: QualCode[] = codeRows.map((c) => ({
      ...rowToQualCode(c),
      id: c.id.startsWith(`${id}::`) ? c.id.slice(id.length + 2) : c.id,
    }));
    let segments = segRows.map(rowToQualSegment);
    if (query.blinded === "1" || query.blinded === "true") {
      segments = segments.filter((sp) => matchesUserCoder(sp.coderId, auth.user));
    }
    const graph = buildQualNetwork(codes, segments, mode);
    const serialized =
      format === "cx2"
        ? serializeToCx2(graph)
        : format === "graphml"
          ? serializeToGraphML(graph)
          : JSON.stringify(graph, null, 2);

    return reply.send({ graph, serialized });
  });

  app.post("/api/workspaces/:id/qual/network/import", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "edit");
    if (!auth) return;

    const parsed = ImportNetworkBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid network import payload" });
    }

    try {
      const graph =
        parsed.data.format === "cx2"
          ? parseFromCx2(parsed.data.data)
          : parseFromGraphML(parsed.data.data);

      await appendQualAudit(db, {
        workspaceId: id,
        userId: auth.user.id,
        action: "IMPORT_NETWORK",
        targetTable: "qual_network",
        targetId: graph.name,
        newObj: {
          format: parsed.data.format,
          nodes: graph.nodes.length,
          edges: graph.edges.length,
        },
      });

      return reply.send({ graph });
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : "Failed to parse network payload",
      });
    }
  });

  app.get("/api/workspaces/:id/qual/audit", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const rows = await db
      .select()
      .from(qualAuditLog)
      .where(eq(qualAuditLog.workspaceId, id))
      .orderBy(desc(qualAuditLog.createdAt))
      .limit(500);

    const entries: QualAuditEntry[] = rows.map((r) => ({
      id: r.id,
      timestampUtc: r.timestampUtc,
      userId: r.userId,
      action: r.action,
      targetTable: r.targetTable,
      targetId: r.targetId,
      previousJson: r.previousJson,
      newJson: r.newJson,
      rationale: r.rationale,
    }));

    return reply.send({ entries });
  });
}
