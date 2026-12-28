// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import fs from "node:fs/promises";
import { promisify } from "node:util";
import zlib from "node:zlib";
import type { FastifyInstance } from "fastify";
import { parseTabularData } from "@imladris/shared";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { requireWorkspacePermission } from "../auth/rbac.js";
import { PathTraversalError, resolveSafeWorkspacePath } from "./files.js";
import { resolveSessionContext } from "./execute.js";

const gunzipAsync = promisify(zlib.gunzip);
const MAX_RAW_BYTES = 16 * 1024 * 1024; // 16 MiB raw file cap
const MAX_GUNZIP_BYTES = 32 * 1024 * 1024; // 32 MiB decompressed cap to block gzip bombs

export async function registerDataGridRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  app.get("/api/workspaces/:id/datagrid", async (req, reply) => {
    const { id } = req.params as { id: string };
    const auth = await requireWorkspacePermission(req, reply, db, config, id, "read");
    if (!auth) return;

    const query = req.query as {
      path?: string;
      varName?: string;
      rowOffset?: string;
      rowLimit?: string;
      colOffset?: string;
      colLimit?: string;
      sortBy?: string;
      sortDir?: string;
      search?: string;
    };

    const rowOffset = Math.max(0, Number.parseInt(query.rowOffset ?? "0", 10) || 0);
    const rowLimit = Math.max(
      1,
      Math.min(1000, Number.parseInt(query.rowLimit ?? "100", 10) || 100)
    );
    const colOffset = Math.max(0, Number.parseInt(query.colOffset ?? "0", 10) || 0);
    const colLimit = Math.max(
      1,
      Math.min(200, Number.parseInt(query.colLimit ?? "50", 10) || 50)
    );
    const sortDir = query.sortDir === "desc" ? "desc" : "asc";

    // Live kernel DataFrame inspection mode
    if (query.varName && query.varName.trim()) {
      const { sessionKey, toolchainId } = await resolveSessionContext(db, id, auth.user.id);
      try {
        const resp = await fetch(`${config.runnerUrl}/inspect-dataframe`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Runner-Secret": config.runnerSharedSecret,
          },
          body: JSON.stringify({
            sessionKey,
            varName: query.varName.trim(),
            rowOffset,
            rowLimit,
            colOffset,
            colLimit,
            ...(toolchainId ? { toolchainId } : {}),
            ...(query.sortBy ? { sortBy: query.sortBy, sortDir } : {}),
            ...(query.search ? { search: query.search } : {}),
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (!resp.ok) {
          const errText = await resp.text().catch(() => "");
          return reply.code(resp.status === 404 ? 404 : 502).send({
            error: errText || `Runner DataFrame inspection failed (HTTP ${resp.status})`,
          });
        }
        return reply.send(await resp.json());
      } catch {
        return reply
          .code(502)
          .send({ error: "Runner service unreachable for DataFrame inspection" });
      }
    }

    if (!query.path) {
      return reply
        .code(400)
        .send({ error: "Provide either ?path=<file> or ?varName=<dataframe>" });
    }

    try {
      const { targetPath, normalizedRel } = resolveSafeWorkspacePath(
        config.workspacesRoot,
        id,
        query.path
      );

      const stat = await fs.stat(targetPath);
      if (!stat.isFile()) {
        return reply.code(400).send({ error: "Target path is not a regular file" });
      }
      if (stat.size > MAX_RAW_BYTES) {
        return reply.code(413).send({
          error: `File exceeds ${MAX_RAW_BYTES / (1024 * 1024)} MiB DataGrid preview limit`,
        });
      }

      const rawBuf = await fs.readFile(targetPath);
      let textContent: string;

      if (normalizedRel.toLowerCase().endsWith(".gz")) {
        try {
          const decompressed = await gunzipAsync(rawBuf, {
            maxOutputLength: MAX_GUNZIP_BYTES,
          });
          textContent = decompressed.toString("utf8");
        } catch (gzErr) {
          const code = (gzErr as NodeJS.ErrnoException)?.code;
          if (code === "ERR_BUFFER_TOO_LARGE") {
            return reply
              .code(413)
              .send({ error: "Decompressed gzip payload exceeds safety limit" });
          }
          return reply
            .code(400)
            .send({ error: "Invalid or corrupted gzip archive" });
        }
      } else {
        textContent = rawBuf.toString("utf8");
      }

      const page = parseTabularData(textContent, normalizedRel, {
        rowOffset,
        rowLimit,
        colOffset,
        colLimit,
        ...(query.sortBy ? { sortBy: query.sortBy, sortDir } : {}),
        ...(query.search ? { search: query.search } : {}),
      });

      return reply.send(page);
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return reply.code(400).send({ error: err.message });
      }
      return reply.code(404).send({ error: "Dataset file not found" });
    }
  });
}
