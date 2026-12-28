// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import type { AppDb } from "../db/client.js";
import { auditEvents } from "../db/schema.js";

type AuditDbExecutor = Pick<AppDb, "insert">;

export async function recordAuditEvent(
  db: AuditDbExecutor,
  params: {
    workspaceId?: string | null;
    userId?: string | null;
    action: string;
    targetPath?: string | null;
    payload?: Record<string, unknown>;
    tx?: AuditDbExecutor;
  }
): Promise<void> {
  const executor = params.tx ?? db;
  await executor.insert(auditEvents).values({
    id: crypto.randomUUID(),
    workspaceId: params.workspaceId ?? null,
    userId: params.userId ?? null,
    action: params.action,
    targetPath: params.targetPath ?? null,
    payloadJson: JSON.stringify(params.payload ?? {}),
    createdAt: Date.now(),
  });
}
