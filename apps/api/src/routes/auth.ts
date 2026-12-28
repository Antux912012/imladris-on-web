// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { inviteTokens, users } from "../db/schema.js";
import { SESSION_COOKIE_NAME, signSessionToken } from "../auth/jwt.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { authenticateRequest } from "../auth/rbac.js";
import { recordAuditEvent } from "../audit/logger.js";

let dummyArgon2idHashPromise: Promise<string> | null = null;
function getDummyArgon2idHash(): Promise<string> {
  if (!dummyArgon2idHashPromise) {
    dummyArgon2idHashPromise = hashPassword(crypto.randomBytes(32).toString("hex"));
  }
  return dummyArgon2idHashPromise;
}

const AVATAR_COLORS = [
  "#3584e4",
  "#26a269",
  "#e66100",
  "#9141ac",
  "#c01c28",
  "#1c71d8",
];

const RegisterBody = z.object({
  email: z.string().email().max(254),
  displayName: z.string().min(1).max(80),
  password: z.string().min(8).max(200),
  inviteToken: z.string().min(1).optional(),
});

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function setSessionCookie(
  reply: { setCookie: (name: string, val: string, opts: Record<string, unknown>) => unknown },
  token: string,
  isHttps: boolean
): void {
  reply.setCookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  // Precompute a real Argon2id dummy hash once at startup for login timing equalization
  await getDummyArgon2idHash();

  app.post(
    "/api/auth/register",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
    const parsed = RegisterBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid registration payload" });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const displayName = parsed.data.displayName.trim();

    if (config.allowedEmailDomains.length > 0) {
      const domain = email.split("@")[1] ?? "";
      if (!config.allowedEmailDomains.includes(domain)) {
        return reply.code(403).send({
          error: "Email domain is not permitted on this server",
        });
      }
    }

    const [userCountRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(users);
    const isFirstUser = Number(userCountRow?.count ?? 0) === 0;

    if (config.registrationMode === "closed") {
      if (!isFirstUser) {
        return reply.code(403).send({ error: "Public registration is disabled" });
      }
    } else if (config.registrationMode === "invite") {
      if (!isFirstUser) {
        if (!parsed.data.inviteToken) {
          return reply
            .code(403)
            .send({ error: "An invite token is required to register on this server" });
        }
        const [inv] = await db
          .select()
          .from(inviteTokens)
          .where(
            and(
              eq(inviteTokens.token, parsed.data.inviteToken),
              gt(inviteTokens.expiresAt, Date.now()),
              lt(inviteTokens.useCount, inviteTokens.maxUses)
            )
          )
          .limit(1);
        if (!inv) {
          return reply.code(403).send({ error: "Invalid or expired invite token" });
        }
      }
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      return reply.code(409).send({ error: "Email already registered" });
    }

    let claimedInviteToken: string | null = null;
    if (!isFirstUser && config.registrationMode === "invite" && parsed.data.inviteToken) {
      const claimed = await db
        .update(inviteTokens)
        .set({ useCount: sql`${inviteTokens.useCount} + 1` })
        .where(
          and(
            eq(inviteTokens.token, parsed.data.inviteToken),
            gt(inviteTokens.expiresAt, Date.now()),
            lt(inviteTokens.useCount, inviteTokens.maxUses)
          )
        )
        .returning({ token: inviteTokens.token });
      if (claimed.length === 0) {
        return reply.code(403).send({ error: "Invalid or expired invite token" });
      }
      claimedInviteToken = claimed[0]!.token;
    }

    const id = crypto.randomUUID();
    const passwordHash = await hashPassword(parsed.data.password);
    const avatarColor =
      AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] ?? "#3584e4";
    const createdAt = Date.now();

    let assignedAdmin = isFirstUser;
    try {
      await db.transaction(async (tx) => {
        const [countInTx] = await tx
          .select({ count: sql<number>`count(*)` })
          .from(users);
        const firstInTx = Number(countInTx?.count ?? 0) === 0;
        assignedAdmin = firstInTx;
        await tx.insert(users).values({
          id,
          email,
          displayName,
          passwordHash,
          avatarColor,
          systemRole: firstInTx ? "ADMIN" : "USER",
          accessLevel: "FULL",
          disabled: false,
          createdAt,
        });
        await recordAuditEvent(db, {
          userId: id,
          action: "auth_register",
          payload: { email, systemRole: firstInTx ? "ADMIN" : "USER" },
          tx,
        });
      });
    } catch (err) {
      if (claimedInviteToken) {
        await db
          .update(inviteTokens)
          .set({ useCount: sql`CASE WHEN ${inviteTokens.useCount} > 0 THEN ${inviteTokens.useCount} - 1 ELSE 0 END` })
          .where(eq(inviteTokens.token, claimedInviteToken));
      }
      throw err;
    }
    const systemRole = assignedAdmin ? "ADMIN" : "USER";
    const accessLevel = "FULL";

    const token = await signSessionToken(
      { sub: id, email, displayName },
      config.jwtSecret
    );
    setSessionCookie(
      reply,
      token,
      req.protocol === "https" || config.publicUrl.startsWith("https://")
    );

    return reply.code(201).send({
      user: {
        id,
        email,
        displayName,
        avatarColor,
        systemRole,
        accessLevel,
        disabled: false,
      },
    });
  });

  app.post(
    "/api/auth/login",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
    const parsed = LoginBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid login payload" });
    }
    const email = parsed.data.email.trim().toLowerCase();

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    // Precomputed real Argon2id hash to equalize latency on unknown emails
    const dummyHash = await getDummyArgon2idHash();
    const passwordOk = user
      ? await verifyPassword(user.passwordHash, parsed.data.password)
      : await verifyPassword(dummyHash, parsed.data.password).catch(() => false);

    if (!user || !passwordOk) {
      await recordAuditEvent(db, {
        userId: user?.id ?? null,
        action: "auth_login_failed",
        payload: { email },
      }).catch((err) => {
        console.error("[audit] Failed to record login failure:", err);
      });
      return reply.code(401).send({ error: "Invalid email or password" });
    }

    if (user.disabled) {
      await recordAuditEvent(db, {
        userId: user.id,
        action: "auth_login_failed",
        payload: { email, reason: "disabled" },
      }).catch((err) => {
        console.error("[audit] Failed to record disabled login failure:", err);
      });
      return reply.code(403).send({
        error: "Account is disabled. Contact your administrator.",
      });
    }

    const token = await signSessionToken(
      { sub: user.id, email: user.email, displayName: user.displayName },
      config.jwtSecret
    );
    setSessionCookie(
      reply,
      token,
      req.protocol === "https" || config.publicUrl.startsWith("https://")
    );

    await recordAuditEvent(db, {
      userId: user.id,
      action: "auth_login",
      payload: { email: user.email },
    }).catch((err) => {
      console.error("[audit] Failed to record login audit:", err);
    });

    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarColor: user.avatarColor,
        systemRole: user.systemRole,
        accessLevel: user.accessLevel,
        disabled: Boolean(user.disabled),
      },
    });
  });

  app.post("/api/auth/logout", async (_req, reply) => {
    reply.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    return reply.send({ ok: true });
  });

  app.get("/api/auth/me", async (req, reply) => {
    const user = await authenticateRequest(req, db, config);
    if (!user) {
      return reply.code(401).send({ error: "Not authenticated" });
    }
    return reply.send({ user, authMode: config.authMode });
  });
}
