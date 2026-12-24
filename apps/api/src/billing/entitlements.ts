// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { eq } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import { planOverrides, subscriptions } from "../db/schema.js";

export type BillingPlanId = "free" | "solo" | "lab" | "enterprise";

export interface PlanEntitlements {
  plan: BillingPlanId;
  label: string;
  priceMonthlyEur: number | null;
  academicMonthlyEur: number | null;
  seatsLimit: number;
  storageLimitMb: number;
  runnerMinutesLimit: number;
  execTimeoutMs: number;
  historyDays: number | null; // null = unlimited
  scientificRunner: boolean;
  ssoEnabled: boolean;
  complianceExports: boolean;
}

export const PLAN_CATALOG: Record<BillingPlanId, PlanEntitlements> = {
  free: {
    plan: "free",
    label: "Free",
    priceMonthlyEur: 0,
    academicMonthlyEur: 0,
    seatsLimit: 2,
    storageLimitMb: 500,
    runnerMinutesLimit: 60,
    execTimeoutMs: 30_000,
    historyDays: 14,
    scientificRunner: false,
    ssoEnabled: false,
    complianceExports: false,
  },
  solo: {
    plan: "solo",
    label: "Solo Researcher",
    priceMonthlyEur: 12,
    academicMonthlyEur: 7,
    seatsLimit: 5,
    storageLimitMb: 10_240,
    runnerMinutesLimit: 600,
    execTimeoutMs: 120_000,
    historyDays: 365,
    scientificRunner: true,
    ssoEnabled: false,
    complianceExports: false,
  },
  lab: {
    plan: "lab",
    label: "Research Lab (10 seats)",
    priceMonthlyEur: 79,
    academicMonthlyEur: 45,
    seatsLimit: 10,
    storageLimitMb: 102_400,
    runnerMinutesLimit: 3_000,
    execTimeoutMs: 300_000,
    historyDays: null,
    scientificRunner: true,
    ssoEnabled: false,
    complianceExports: false,
  },
  enterprise: {
    plan: "enterprise",
    label: "Institution & Enterprise",
    priceMonthlyEur: null,
    academicMonthlyEur: null,
    seatsLimit: 1_000,
    storageLimitMb: 512_000,
    runnerMinutesLimit: 20_000,
    execTimeoutMs: 300_000,
    historyDays: null,
    scientificRunner: true,
    ssoEnabled: true,
    complianceExports: true,
  },
};

export function normalizePlanId(raw: string | null | undefined): BillingPlanId {
  if (raw === "solo" || raw === "lab" || raw === "enterprise") return raw;
  return "free";
}

export async function getPlanEntitlements(
  db: AppDb,
  ownerId: string
): Promise<PlanEntitlements> {
  try {
    const now = Date.now();
    const [override] = await db
      .select({ plan: planOverrides.plan, expiresAt: planOverrides.expiresAt })
      .from(planOverrides)
      .where(eq(planOverrides.ownerId, ownerId))
      .limit(1);

    if (override && (!override.expiresAt || override.expiresAt > now)) {
      return PLAN_CATALOG[normalizePlanId(override.plan)];
    }

    const [sub] = await db
      .select({
        plan: subscriptions.plan,
        status: subscriptions.status,
        seatsLimit: subscriptions.seatsLimit,
        storageLimitMb: subscriptions.storageLimitMb,
        runnerMinutesLimit: subscriptions.runnerMinutesLimit,
      })
      .from(subscriptions)
      .where(eq(subscriptions.ownerId, ownerId))
      .limit(1);

    if (sub && (sub.status === "active" || sub.status === "trialing")) {
      const base = PLAN_CATALOG[normalizePlanId(sub.plan)];
      return {
        ...base,
        seatsLimit: sub.seatsLimit,
        storageLimitMb: sub.storageLimitMb,
        runnerMinutesLimit: sub.runnerMinutesLimit,
      };
    }
  } catch {
    // Graceful fallback if billing tables have not been migrated yet
  }
  return PLAN_CATALOG.free;
}
