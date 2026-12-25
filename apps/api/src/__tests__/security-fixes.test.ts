// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../server.js";

describe("@imladris/api security fixes (billing webhook & git routes)", () => {
  let built: BuiltApp;
  let tmpDir: string;
  let adminCookie = "";
  let adminUserId = "";
  let workspaceId = "";
  const webhookSecret = "unit-test-billing-webhook-secret";
  const prevSecret = process.env.BILLING_WEBHOOK_SECRET;

  beforeAll(async () => {
    process.env.BILLING_WEBHOOK_SECRET = webhookSecret;
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "imladris-secfix-test-"));
    built = await buildApp({
      databaseUrl: ":memory:",
      workspacesRoot: path.join(tmpDir, "workspaces"),
      jwtSecret: "test-jwt-secret-must-be-at-least-32-characters-long",
      runnerSharedSecret: "test-runner-secret-must-be-16chars",
      adminEmail: "sec@lab.org",
      adminPassword: "SecPassword123!",
      adminDisplayName: "Dr. Sec\r\nInjected",
      airGappedMode: false,
    });

    const loginRes = await built.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "sec@lab.org", password: "SecPassword123!" },
    });
    adminCookie = String(loginRes.headers["set-cookie"]).split(";")[0]!;
    adminUserId = loginRes.json().user.id;

    const wsRes = await built.app.inject({
      method: "POST",
      url: "/api/workspaces",
      headers: { cookie: adminCookie },
      payload: { name: "Security Fix Test WS" },
    });
    workspaceId = wsRes.json().workspace.id;
  });

  afterAll(async () => {
    if (prevSecret === undefined) {
      delete process.env.BILLING_WEBHOOK_SECRET;
    } else {
      process.env.BILLING_WEBHOOK_SECRET = prevSecret;
    }
    await built.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  function signBody(raw: string): string {
    return crypto.createHmac("sha256", webhookSecret).update(raw, "utf8").digest("hex");
  }

  it("verifies billing webhook HMAC against raw body with whitespace and arbitrary key order", async () => {
    const raw = `{\n  "status": "trialing",\n  "plan": "solo",\n  "ownerId": "${adminUserId}"\n}`;
    const res = await built.app.inject({
      method: "POST",
      url: "/api/billing/webhook",
      headers: {
        "content-type": "application/json",
        "x-imladris-signature": `sha256=${signBody(raw)}`,
      },
      payload: raw,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, plan: "solo" });
  });

  it("rejects billing webhook with invalid subscription status", async () => {
    const raw = JSON.stringify({ ownerId: adminUserId, plan: "solo", status: "compromised" });
    const res = await built.app.inject({
      method: "POST",
      url: "/api/billing/webhook",
      headers: {
        "content-type": "application/json",
        "x-imladris-signature": signBody(raw),
      },
      payload: raw,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/status/i);
  });

  it("defaults omitted billing webhook status to active", async () => {
    const raw = JSON.stringify({ ownerId: adminUserId, plan: "free" });
    const res = await built.app.inject({
      method: "POST",
      url: "/api/billing/webhook",
      headers: {
        "content-type": "application/json",
        "x-imladris-signature": signBody(raw),
      },
      payload: raw,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, plan: "free" });
  });

  it("rejects unsafe branch names in git config", async () => {
    for (const branch of ["--upload-pack=evil", "-b", "main..dev", "a//b", "topic.lock"]) {
      const res = await built.app.inject({
        method: "POST",
        url: `/api/workspaces/${workspaceId}/git/config`,
        headers: { cookie: adminCookie },
        payload: { remoteUrl: "https://example.com/repo.git", branch },
      });
      expect(res.statusCode).toBe(400);
    }
  });

  it("returns 502 JSON error instead of 500 when git pull or push fails", async () => {
    const pullRes = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${workspaceId}/git/sync`,
      headers: { cookie: adminCookie },
      payload: { action: "pull" },
    });
    expect(pullRes.statusCode).toBe(502);
    expect(pullRes.json().error).toMatch(/git pull failed/i);

    const pushRes = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${workspaceId}/git/sync`,
      headers: { cookie: adminCookie },
      payload: { action: "push" },
    });
    expect(pushRes.statusCode).toBe(502);
    expect(pushRes.json().error).toMatch(/git push failed/i);
  });

  it("sanitizes control characters from git author displayName on commit", async () => {
    await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${workspaceId}/files`,
      headers: { cookie: adminCookie },
      payload: { path: "note.md", content: "hello" },
    });
    const commitRes = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${workspaceId}/git/sync`,
      headers: { cookie: adminCookie },
      payload: { action: "commit", message: "Test commit" },
    });
    expect(commitRes.statusCode).toBe(200);
    expect(commitRes.json().ok).toBe(true);
    expect(commitRes.json().commitHash).toBeTruthy();
  });
});
