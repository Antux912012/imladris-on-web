// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { ExportRequestSchema } from "@imladris/shared";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import {
  hasAccessLevelPermission,
  hasPermission,
  requireWorkspacePermission,
} from "../auth/rbac.js";
import { resolveSessionContext } from "./execute.js";
import { PathTraversalError, resolveSafeWorkspacePath } from "./files.js";

function sanitizeDownloadName(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]/g, "_") || "export";
}

export async function registerExportRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  app.post(
    "/api/workspaces/:id/export",
    { config: { rateLimit: { max: 15, timeWindow: "1 minute" } } },
    async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "export");
    if (!auth) return;

    const parsed = ExportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid export payload" });
    }

    let normalizedRel = parsed.data.path;
    try {
      normalizedRel = resolveSafeWorkspacePath(config.workspacesRoot, id, parsed.data.path).normalizedRel;
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(400).send({ error: "Invalid export path" });
    }

    const allowExecute =
      hasPermission(auth.role, "execute") &&
      (auth.user.systemRole === "ADMIN" ||
        hasAccessLevelPermission(auth.user.accessLevel, "execute"));

    const { sessionKey, toolchainId } = await resolveSessionContext(db, id, auth.user.id);
    let resp: Response;
    try {
      resp = await fetch(`${config.runnerUrl}/export`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runner-Secret": config.runnerSharedSecret,
        },
        body: JSON.stringify({
          workspaceId: id,
          sessionKey,
          sourcePath: normalizedRel,
          format: parsed.data.format,
          includeProvenance: true,
          allowExecute,
          ...(toolchainId ? { toolchainId } : {}),
        }),
        signal: AbortSignal.timeout(130000),
      });
    } catch {
      return reply.code(502).send({ error: "Runner export service unreachable or timed out" });
    }

    if (!resp.ok) {
      return reply.code(502).send({ error: `Export failed (HTTP ${resp.status})` });
    }

    return reply.send(await resp.json());
  });

  app.get("/api/workspaces/:id/export/download", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "export");
    if (!auth) return;

    const query = req.query as { path?: string };
    if (!query.path) {
      return reply.code(400).send({ error: "Missing path query parameter" });
    }

    try {
      const { targetPath, normalizedRel } = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        query.path,
        { allowExports: true }
      );
      if (!normalizedRel.startsWith(".imladris_exports/")) {
        return reply.code(403).send({ error: "Downloads are restricted to exported artifacts" });
      }
      const st = await fs.lstat(targetPath);
      if (!st.isFile() || st.isSymbolicLink()) {
        return reply.code(404).send({ error: "Exported file not found" });
      }
      const filename = sanitizeDownloadName(path.basename(targetPath));
      reply.header("X-Content-Type-Options", "nosniff");
      reply.header("Content-Type", "application/octet-stream");
      reply.header("Content-Disposition", `attachment; filename="${filename}"`);
      return reply.send(fsSync.createReadStream(targetPath));
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(404).send({ error: "Export artifact not found" });
    }
  });
}
