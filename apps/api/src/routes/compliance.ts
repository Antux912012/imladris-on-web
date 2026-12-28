// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { and, count, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { auditEvents, electronicSignatures, users } from "../db/schema.js";
import { verifyPassword } from "../auth/password.js";
import { requireAdmin, requireAuth, requireWorkspacePermission } from "../auth/rbac.js";
import { recordAuditEvent } from "../audit/logger.js";

const SignDocumentBody = z.object({
  path: z.string().min(1).max(300),
  meaning: z.string().min(2).max(120),
  reason: z.string().max(400).default(""),
  password: z.string().min(1),
});

function resolveSafeDocPath(workspacesRoot: string, workspaceId: string, relPath: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(workspaceId)) {
    throw new Error("Invalid workspace identifier");
  }
  const wsRoot = path.resolve(workspacesRoot, workspaceId);
  const realRoot = fsSync.existsSync(wsRoot) ? fsSync.realpathSync(wsRoot) : wsRoot;
  const resolved = path.resolve(realRoot, relPath);
  if (!resolved.startsWith(realRoot + path.sep) && resolved !== realRoot) {
    throw new Error("Path traversal blocked");
  }
  if (fsSync.existsSync(resolved)) {
    const realTarget = fsSync.realpathSync(resolved);
    if (!realTarget.startsWith(realRoot + path.sep) && realTarget !== realRoot) {
      throw new Error("Symlink escape blocked");
    }
    return realTarget;
  }
  return resolved;
}

export async function registerComplianceRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  app.get<{
    Querystring: { action?: string; userId?: string; workspaceId?: string; limit?: string };
  }>("/api/admin/audit", async (req, reply) => {
    const admin = await requireAdmin(req, reply, db, config);
    if (!admin) return;

    const limit = Math.min(Math.max(Number(req.query.limit ?? 100), 1), 500);
    const conditions = [];
    if (req.query.action) conditions.push(eq(auditEvents.action, req.query.action));
    if (req.query.userId) conditions.push(eq(auditEvents.userId, req.query.userId));
    if (req.query.workspaceId) {
      conditions.push(eq(auditEvents.workspaceId, req.query.workspaceId));
    }

    const rows = await db
      .select({
        id: auditEvents.id,
        workspaceId: auditEvents.workspaceId,
        userId: auditEvents.userId,
        userEmail: users.email,
        action: auditEvents.action,
        targetPath: auditEvents.targetPath,
        payloadJson: auditEvents.payloadJson,
        createdAt: auditEvents.createdAt,
      })
      .from(auditEvents)
      .leftJoin(users, eq(auditEvents.userId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(auditEvents.createdAt))
      .limit(limit);

    return reply.send({ events: rows });
  });

  app.get<{ Querystring: { format?: string } }>(
    "/api/admin/audit/export",
    async (req, reply) => {
      const admin = await requireAdmin(req, reply, db, config);
      if (!admin) return;

      const rows = await db
        .select({
          id: auditEvents.id,
          workspaceId: auditEvents.workspaceId,
          userId: auditEvents.userId,
          userEmail: users.email,
          action: auditEvents.action,
          targetPath: auditEvents.targetPath,
          payloadJson: auditEvents.payloadJson,
          createdAt: auditEvents.createdAt,
        })
        .from(auditEvents)
        .leftJoin(users, eq(auditEvents.userId, users.id))
        .orderBy(desc(auditEvents.createdAt))
        .limit(1000);

      if (req.query.format === "csv") {
        const escape = (v: unknown) => {
          let s = String(v ?? "");
          if (/^[=+\-@\t\r]/.test(s)) {
            s = `'${s}`;
          }
          return `"${s.replace(/"/g, '""')}"`;
        };
        const header = "id,createdAt,action,userEmail,workspaceId,targetPath,payloadJson";
        const lines = rows.map((r) =>
          [
            escape(r.id),
            escape(new Date(r.createdAt).toISOString()),
            escape(r.action),
            escape(r.userEmail ?? ""),
            escape(r.workspaceId ?? ""),
            escape(r.targetPath ?? ""),
            escape(r.payloadJson),
          ].join(",")
        );
        reply.header("Content-Type", "text/csv; charset=utf-8");
        reply.header(
          "Content-Disposition",
          'attachment; filename="imladris-audit-log.csv"'
        );
        return reply.send([header, ...lines].join("\n"));
      }

      reply.header("Content-Type", "application/json; charset=utf-8");
      reply.header(
        "Content-Disposition",
        'attachment; filename="imladris-audit-log.json"'
      );
      return reply.send({ exportedAt: new Date().toISOString(), events: rows });
    }
  );

  app.get<{ Params: { id: string }; Querystring: { path?: string } }>(
    "/api/workspaces/:id/signatures",
    async (req, reply) => {
      const auth = await requireWorkspacePermission(
        req,
        reply,
        db,
        config,
        req.params.id,
        "read"
      );
      if (!auth) return;

      const conds = [eq(electronicSignatures.workspaceId, req.params.id)];
      if (req.query.path) {
        conds.push(eq(electronicSignatures.relPath, req.query.path));
      }

      const rows = await db
        .select()
        .from(electronicSignatures)
        .where(and(...conds))
        .orderBy(desc(electronicSignatures.signedAt));

      return reply.send({ signatures: rows });
    }
  );

  app.post<{ Params: { id: string } }>(
    "/api/workspaces/:id/signatures",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const auth = await requireWorkspacePermission(
        req,
        reply,
        db,
        config,
        req.params.id,
        "comment"
      );
      if (!auth) return;
      if (auth.user.systemRole !== "ADMIN" && auth.user.accessLevel === "VIEWER") {
        return reply.code(403).send({ error: "VIEWER accounts cannot electronically sign documents" });
      }

      const parsed = SignDocumentBody.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Invalid electronic signature payload" });
      }

      // 21 CFR Part 11 §11.200 requires password re-verification at signing time
      const [userRow] = await db
        .select()
        .from(users)
        .where(eq(users.id, auth.user.id))
        .limit(1);
      if (!userRow || !(await verifyPassword(userRow.passwordHash, parsed.data.password))) {
        await recordAuditEvent(db, {
          workspaceId: req.params.id,
          userId: auth.user.id,
          action: "signature_reauth_failed",
          targetPath: parsed.data.path,
        });
        return reply.code(401).send({ error: "Password re-verification failed" });
      }

      let content = "";
      try {
        const absPath = resolveSafeDocPath(
          config.workspacesRoot,
          req.params.id,
          parsed.data.path
        );
        content = await fs.readFile(absPath, "utf8");
      } catch {
        return reply.code(404).send({ error: "Target document not found" });
      }

      const sha256Hash = crypto.createHash("sha256").update(content, "utf8").digest("hex");
      const signedAt = Date.now();
      const hmacSecret = process.env.SIGNATURE_HMAC_SECRET?.trim();
      if (!hmacSecret && config.mode === "vps") {
        return reply.code(503).send({
          error:
            "Electronic signing requires a dedicated SIGNATURE_HMAC_SECRET configured in VPS mode",
        });
      }
      const signingKey = hmacSecret || config.jwtSecret;
      const signatureHash = crypto
        .createHmac("sha256", signingKey)
        .update(
          `${req.params.id}|${parsed.data.path}|${auth.user.id}|${parsed.data.meaning}|${sha256Hash}|${signedAt}`
        )
        .digest("hex");

      const id = crypto.randomUUID();
      await db.insert(electronicSignatures).values({
        id,
        workspaceId: req.params.id,
        relPath: parsed.data.path,
        userId: auth.user.id,
        userEmail: auth.user.email,
        userName: auth.user.displayName,
        meaning: parsed.data.meaning.trim(),
        reason: parsed.data.reason.trim(),
        sha256Hash,
        signatureHash,
        signedAt,
      });

      await recordAuditEvent(db, {
        workspaceId: req.params.id,
        userId: auth.user.id,
        action: "document_signed",
        targetPath: parsed.data.path,
        payload: { meaning: parsed.data.meaning, sha256Hash, signatureHash },
      });

      return reply.code(201).send({
        signature: {
          id,
          workspaceId: req.params.id,
          relPath: parsed.data.path,
          userId: auth.user.id,
          userEmail: auth.user.email,
          userName: auth.user.displayName,
          meaning: parsed.data.meaning.trim(),
          reason: parsed.data.reason.trim(),
          sha256Hash,
          signatureHash,
          signedAt,
        },
      });
    }
  );

  app.get<{ Params: { id: string; sigId: string } }>(
    "/api/workspaces/:id/signatures/:sigId/verify",
    async (req, reply) => {
      const auth = await requireWorkspacePermission(
        req,
        reply,
        db,
        config,
        req.params.id,
        "read"
      );
      if (!auth) return;

      const [sig] = await db
        .select()
        .from(electronicSignatures)
        .where(
          and(
            eq(electronicSignatures.id, req.params.sigId),
            eq(electronicSignatures.workspaceId, req.params.id)
          )
        )
        .limit(1);

      if (!sig) {
        return reply.code(404).send({ error: "Electronic signature not found" });
      }

      const hmacSecret = process.env.SIGNATURE_HMAC_SECRET?.trim();
      if (!hmacSecret && config.mode === "vps") {
        return reply.code(503).send({
          error:
            "Signature verification requires a dedicated SIGNATURE_HMAC_SECRET configured in VPS mode",
        });
      }
      const signingKey = hmacSecret || config.jwtSecret;
      const expectedHmac = crypto
        .createHmac("sha256", signingKey)
        .update(
          `${sig.workspaceId}|${sig.relPath}|${sig.userId}|${sig.meaning}|${sig.sha256Hash}|${sig.signedAt}`
        )
        .digest("hex");

      const expectedBuf = Buffer.from(expectedHmac, "hex");
      const storedBuf = Buffer.from(sig.signatureHash, "hex");
      const hmacValid =
        expectedBuf.length === storedBuf.length &&
        crypto.timingSafeEqual(expectedBuf, storedBuf);

      let documentExists = false;
      let currentSha256: string | null = null;
      let documentMatches = false;
      try {
        const absPath = resolveSafeDocPath(
          config.workspacesRoot,
          req.params.id,
          sig.relPath
        );
        const content = await fs.readFile(absPath, "utf8");
        documentExists = true;
        currentSha256 = crypto
          .createHash("sha256")
          .update(content, "utf8")
          .digest("hex");
        documentMatches = currentSha256 === sig.sha256Hash;
      } catch {
        // Document missing or unreadable
      }

      return reply.send({
        signatureId: sig.id,
        relPath: sig.relPath,
        signedAt: sig.signedAt,
        storedSha256: sig.sha256Hash,
        currentSha256,
        documentExists,
        documentMatches,
        hmacValid,
        valid: documentExists && documentMatches && hmacValid,
        verifiedAt: new Date().toISOString(),
      });
    }
  );

  app.get("/api/compliance/validation-report", async (req, reply) => {
    const user = await requireAdmin(req, reply, db, config);
    if (!user) return;

    const [auditRow] = await db.select({ value: count() }).from(auditEvents);
    const [sigRow] = await db.select({ value: count() }).from(electronicSignatures);

    const databaseDialect =
      config.databaseUrl.startsWith("postgres://") ||
      config.databaseUrl.startsWith("postgresql://")
        ? "postgresql"
        : "sqlite";

    const reportMetadata = {
      service: "imladris-api",
      version: "0.3.0",
      timestamp: new Date().toISOString(),
      airGappedMode: config.airGappedMode,
      aiAllowCloud: config.aiAllowCloud,
      authMode: config.authMode,
      databaseDialect,
      totalAuditEvents: Number(auditRow?.value ?? 0),
      totalElectronicSignatures: Number(sigRow?.value ?? 0),
    };

    const sha256Attestation = crypto
      .createHash("sha256")
      .update(JSON.stringify(reportMetadata), "utf8")
      .digest("hex");

    return reply.send({
      ...reportMetadata,
      sha256Attestation,
    });
  });
}
