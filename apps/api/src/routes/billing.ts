// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { authenticateRequest } from "../auth/rbac.js";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { subscriptions, usageEvents } from "../db/schema.js";
import {
  PLAN_CATALOG,
  getPlanEntitlements,
  normalizePlanId,
} from "../billing/entitlements.js";

const ALLOWED_SUBSCRIPTION_STATUSES = new Set([
  "active",
  "trialing",
  "past_due",
  "canceled",
  "paused",
  "incomplete",
]);

function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");
  const provided = signatureHeader.trim().replace(/^sha256=/i, "");
  if (expected.length !== provided.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(provided, "hex")
    );
  } catch {
    return false;
  }
}

export async function registerBillingRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  // Public plan catalog for pricing cards / Upgrade modal
  app.get("/api/billing/plans", async () => {
    return {
      currency: "EUR",
      merchantOfRecordRecommended: "paddle_or_lemonsqueezy",
      academicDiscountNote: "40–50% off for verified .edu/.ac.*/nonprofit emails; 2 months free on annual billing.",
      plans: Object.values(PLAN_CATALOG),
    };
  });

  // Current authenticated user's entitlements & monthly runner usage
  app.get("/api/billing/entitlements", async (req, reply) => {
    const user = await authenticateRequest(req, db, config);
    if (!user) {
      return reply.code(401).send({ error: "Authentication required" });
    }

    const entitlements = await getPlanEntitlements(db, user.id);
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    let usedRunnerSeconds = 0;
    try {
      const [row] = await db
        .select({
          total: sql<number>`coalesce(sum(${usageEvents.quantity}), 0)`,
        })
        .from(usageEvents)
        .where(
          and(
            eq(usageEvents.userId, user.id),
            eq(usageEvents.eventType, "runner_seconds"),
            gte(usageEvents.createdAt, monthStart.getTime())
          )
        );
      usedRunnerSeconds = Number(row?.total ?? 0);
    } catch {
      usedRunnerSeconds = 0;
    }

    return {
      entitlements,
      usage: {
        runnerMinutesUsed: Math.round((usedRunnerSeconds / 60) * 10) / 10,
        runnerMinutesLimit: entitlements.runnerMinutesLimit,
      },
    };
  });

  // HMAC-verified webhook handler (Paddle / Lemon Squeezy / Stripe adapter)
  await app.register(async (webhookScope) => {
    webhookScope.addContentTypeParser(
      "application/json",
      { parseAs: "string" },
      (req, body, done) => {
        const raw = typeof body === "string" ? body : String(body ?? "");
        (req as unknown as { rawBody?: string }).rawBody = raw;
        if (!raw.trim()) {
          done(null, {});
          return;
        }
        try {
          done(null, JSON.parse(raw));
        } catch (err) {
          done(err as Error, undefined);
        }
      }
    );

    webhookScope.post(
      "/api/billing/webhook",
      { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
      async (req, reply) => {
        const secret = process.env.BILLING_WEBHOOK_SECRET?.trim() ?? "";
        if (!secret) {
          return reply.code(503).send({
            error: "Billing webhooks are not configured on this instance.",
          });
        }

        const rawBody =
          (req as unknown as { rawBody?: string }).rawBody ??
          JSON.stringify(req.body ?? {});
        const sig =
          (req.headers["x-imladris-signature"] as string | undefined) ??
          (req.headers["x-signature"] as string | undefined);
        if (!verifyWebhookSignature(rawBody, sig, secret)) {
          return reply.code(401).send({ error: "Invalid webhook signature" });
        }

        const payload = (req.body ?? {}) as {
          ownerId?: string;
          plan?: string;
          status?: string;
          providerCustomerId?: string;
          providerSubscriptionId?: string;
          academicDiscount?: boolean;
          currentPeriodEnd?: number;
        };
        if (!payload.ownerId) {
          return reply.code(400).send({ error: "Missing ownerId" });
        }

        const status = payload.status === undefined ? "active" : payload.status;
        if (typeof status !== "string" || !ALLOWED_SUBSCRIPTION_STATUSES.has(status)) {
          return reply.code(400).send({ error: "Invalid subscription status" });
        }

        const planId = normalizePlanId(payload.plan);
        const spec = PLAN_CATALOG[planId];
        const now = Date.now();
        const [existing] = await db
          .select({ id: subscriptions.id })
          .from(subscriptions)
          .where(eq(subscriptions.ownerId, payload.ownerId))
          .limit(1);

        if (existing) {
          await db
            .update(subscriptions)
            .set({
              plan: planId,
              status,
              providerCustomerId: payload.providerCustomerId ?? null,
              providerSubscriptionId: payload.providerSubscriptionId ?? null,
              seatsLimit: spec.seatsLimit,
              storageLimitMb: spec.storageLimitMb,
              runnerMinutesLimit: spec.runnerMinutesLimit,
              academicDiscount: Boolean(payload.academicDiscount),
              currentPeriodEnd: payload.currentPeriodEnd ?? null,
              updatedAt: now,
            })
            .where(eq(subscriptions.id, existing.id));
        } else {
          await db.insert(subscriptions).values({
            id: crypto.randomUUID(),
            ownerId: payload.ownerId,
            plan: planId,
            status,
            providerCustomerId: payload.providerCustomerId ?? null,
            providerSubscriptionId: payload.providerSubscriptionId ?? null,
            seatsLimit: spec.seatsLimit,
            storageLimitMb: spec.storageLimitMb,
            runnerMinutesLimit: spec.runnerMinutesLimit,
            academicDiscount: Boolean(payload.academicDiscount),
            currentPeriodEnd: payload.currentPeriodEnd ?? null,
            updatedAt: now,
          });
        }

        return { ok: true, plan: planId };
      }
    );
  });
}
