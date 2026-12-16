// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export type ElberethModel = "continuous" | "proportions" | "survival";

export interface ElberethInput {
  model: ElberethModel;
  alpha: number; // Two-sided Type I error rate (e.g. 0.05)
  power: number; // Target statistical power 1 - beta (e.g. 0.80)
  // For continuous: effectSize = Cohen's d, allocationRatio = n2/n1
  effectSize?: number;
  allocationRatio?: number;
  // For proportions: p1 = control proportion, p2 = treatment proportion
  p1?: number;
  p2?: number;
  // For survival: hazardRatio = HR, eventProbability = P(event)
  hazardRatio?: number;
  eventProbability?: number;
  // Attrition / dropout percentage (0..50) or fraction (if <= 0.5? Wait: let's document clearly: percent 0..50)
  dropoutPercent?: number;
}

export interface ElberethResult {
  valid: boolean;
  error?: string;
  model: ElberethModel;
  alpha: number;
  power: number;
  n1: number;
  n2: number;
  evaluableN: number;
  enrolledN: number;
  requiredEvents: number;
  dropoutPercent: number;
  summary: string;
  sapMarkdown: string;
}

export interface PowerCurvePoint {
  totalN: number;
  power: number;
}

export type CdiscTemplateKind = "adsl_table1" | "adtte_km" | "cox_ph";

/**
 * Abramowitz & Stegun rational approximation to standard normal quantile Phi^-1(p),
 * matching native ClinicalBiostatsPopover.normal_quantile.
 */
export function normalQuantile(p: number): number {
  if (p <= 0) return -8.0;
  if (p >= 1) return 8.0;
  if (Math.abs(p - 0.5) < 1e-12) return 0.0;

  const q = p < 0.5 ? p : 1.0 - p;
  const t = Math.sqrt(-2.0 * Math.log(q));
  const c0 = 2.515517;
  const c1 = 0.802853;
  const c2 = 0.010328;
  const d1 = 1.432788;
  const d2 = 0.189269;
  const d3 = 0.001308;
  const z =
    t - ((c2 * t + c1) * t + c0) / (((d3 * t + d2) * t + d1) * t + 1.0);
  return p < 0.5 ? -z : z;
}

/**
 * Complementary error function approximation (Abramowitz & Stegun 7.1.26, max error 1.5e-7).
 */
export function erfcApprox(x: number): number {
  const z = Math.abs(x);
  const t = 1.0 / (1.0 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t *
                                  (1.48851587 +
                                    t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2.0 - ans;
}

export function normalCdf(z: number): number {
  return 0.5 * erfcApprox(-z / Math.SQRT2);
}

export function calculateSampleSize(input: ElberethInput): ElberethResult {
  const rawAlpha = input.alpha ?? 0.05;
  const rawPower = input.power ?? 0.8;
  const dropoutPercent = Math.min(95, Math.max(0, input.dropoutPercent ?? 10));
  const dropout = dropoutPercent / 100.0;

  if (
    !Number.isFinite(rawAlpha) ||
    rawAlpha <= 0 ||
    rawAlpha >= 1 ||
    !Number.isFinite(rawPower) ||
    rawPower <= rawAlpha ||
    rawPower >= 1
  ) {
    return {
      valid: false,
      error: "Invalid: require 0 < alpha < power < 1",
      model: input.model,
      alpha: rawAlpha,
      power: rawPower,
      n1: 0,
      n2: 0,
      evaluableN: 0,
      enrolledN: 0,
      requiredEvents: 0,
      dropoutPercent,
      summary: "Invalid: require 0 < alpha < power < 1",
      sapMarkdown: "",
    };
  }

  const alpha = rawAlpha;
  const power = rawPower;

  const zAlpha = normalQuantile(1.0 - alpha / 2.0);
  const zBeta = normalQuantile(power);

  let n1 = 0;
  let n2 = 0;
  let evaluableN = 0;
  let requiredEvents = 0;
  let summary = "";
  let designName = "Two-Sample Student's t-Test";

  if (input.model === "continuous") {
    const d = Math.max(0.05, Math.abs(input.effectSize ?? 0.5));
    const k = Math.max(0.1, input.allocationRatio ?? 1.0);
    const n1Raw =
      ((1.0 + 1.0 / k) * Math.pow(zAlpha + zBeta, 2)) / (d * d) +
      (zAlpha * zAlpha) / (2.0 * (1.0 + k));
    n1 = Math.ceil(n1Raw);
    n2 = Math.ceil(k * n1);
    evaluableN = n1 + n2;
    summary = `Arm 1: ${n1} | Arm 2: ${n2} (Cohen's d = ${d.toFixed(2)})`;
  } else if (input.model === "proportions") {
    designName = "Two-Sample Binomial Proportions Test (Fleiss Continuity-Corrected)";
    const p1 = Math.min(0.999, Math.max(0.001, input.p1 ?? 0.3));
    const p2 = Math.min(0.999, Math.max(0.001, input.p2 ?? 0.5));
    const diff = Math.abs(p2 - p1);
    if (diff < 0.005) {
      return {
        valid: false,
        error: "Invalid: p1 and p2 must differ by at least 0.005",
        model: input.model,
        alpha,
        power,
        n1: 0,
        n2: 0,
        evaluableN: 0,
        enrolledN: 0,
        requiredEvents: 0,
        dropoutPercent,
        summary: "Invalid: p1 and p2 must differ by at least 0.005",
        sapMarkdown: "",
      };
    }
    const pBar = 0.5 * (p1 + p2);
    const num =
      zAlpha * Math.sqrt(2.0 * pBar * (1.0 - pBar)) +
      zBeta * Math.sqrt(p1 * (1.0 - p1) + p2 * (1.0 - p2));
    const nRaw = (num * num) / (diff * diff);
    const cc =
      (nRaw / 4.0) *
      Math.pow(1.0 + Math.sqrt(1.0 + 4.0 / (nRaw * diff)), 2);
    n1 = Math.ceil(cc);
    n2 = n1;
    evaluableN = n1 + n2;
    summary = `${n1} per arm (Fleiss CC, Δp = ${(diff * 100).toFixed(1)}%)`;
  } else {
    designName = "Two-Sided Log-Rank Survival Test (Schoenfeld Formula)";
    const hr = input.hazardRatio ?? 0.65;
    if (hr <= 0 || Math.abs(hr - 1.0) < 0.02) {
      return {
        valid: false,
        error: "Invalid: Hazard Ratio cannot be 1.00 (null effect)",
        model: input.model,
        alpha,
        power,
        n1: 0,
        n2: 0,
        evaluableN: 0,
        enrolledN: 0,
        requiredEvents: 0,
        dropoutPercent,
        summary: "Invalid: Hazard Ratio cannot be 1.00 (null effect)",
        sapMarkdown: "",
      };
    }
    const evProb = Math.min(1.0, Math.max(0.05, input.eventProbability ?? 0.6));
    const k = Math.max(0.1, input.allocationRatio ?? 1.0);
    const logHr = Math.log(hr);
    const reqEv =
      (((1.0 + k) * (1.0 + k)) / k) * (Math.pow(zAlpha + zBeta, 2) / (logHr * logHr));
    requiredEvents = Math.ceil(reqEv);
    const rawEvalN = Math.ceil(requiredEvents / evProb);
    n1 = Math.ceil(rawEvalN / (1.0 + k));
    n2 = Math.ceil(k * n1);
    evaluableN = n1 + n2;
    summary =
      k === 1.0
        ? `Required Events: ${requiredEvents} | ${n1} per arm (HR = ${hr.toFixed(2)})`
        : `Required Events: ${requiredEvents} | Arm 1: ${n1} | Arm 2: ${n2} (HR = ${hr.toFixed(2)}, r = ${k.toFixed(2)})`;
  }

  const enrolledN = Math.ceil(evaluableN / Math.max(0.05, 1.0 - dropout));
  const powerPct = Math.round(power * 100);
  const sapMarkdown = [
    "### Statistical Power & Sample Size Justification (ICH E9)",
    "",
    `To achieve **${powerPct}% statistical power** ($1 - \\beta = ${power.toFixed(2)}$) at a two-sided Type I error rate of **$\\alpha = ${alpha.toFixed(3)}$** using a **${designName}**, a minimum of **$N = ${evaluableN}$ evaluable subjects** (${summary}) is required. Accounting for an anticipated **${dropoutPercent.toFixed(1)}% attrition/dropout rate**, the study will enroll **$N_{\\text{total}} = ${enrolledN}$ subjects**.`,
    "",
    "| Study Design Parameter | Specification |",
    "| :--- | :--- |",
    `| **Primary Hypothesis Test** | ${designName} |`,
    `| **Two-Sided Significance Level ($\\alpha$)** | ${alpha.toFixed(3)} |`,
    `| **Target Statistical Power ($1 - \\beta$)** | ${powerPct}% |`,
    `| **Minimum Evaluable Sample Size ($N_{\\text{eval}}$)** | ${evaluableN} |`,
    `| **Attrition-Adjusted Enrollment ($N_{\\text{enrolled}}$)** | ${enrolledN} (${dropoutPercent.toFixed(1)}% dropout) |`,
  ].join("\n");

  return {
    valid: true,
    model: input.model,
    alpha,
    power,
    n1,
    n2,
    evaluableN,
    enrolledN,
    requiredEvents,
    dropoutPercent,
    summary,
    sapMarkdown,
  };
}

function computePowerForTotalN(input: ElberethInput, totalN: number): number {
  const alpha = Math.min(0.5, Math.max(1e-6, input.alpha || 0.05));
  const zAlpha = normalQuantile(1.0 - alpha / 2.0);

  if (input.model === "continuous") {
    const d = Math.max(0.05, Math.abs(input.effectSize ?? 0.5));
    const k = Math.max(0.1, input.allocationRatio ?? 1.0);
    const n1 = Math.max(
      1.0,
      totalN / (1.0 + k) - (zAlpha * zAlpha) / (2.0 * (1.0 + k))
    );
    const se = Math.sqrt((1.0 + 1.0 / k) / n1);
    return Math.min(1, Math.max(0, normalCdf(d / se - zAlpha)));
  }

  if (input.model === "proportions") {
    const p1 = Math.min(0.999, Math.max(0.001, input.p1 ?? 0.3));
    const p2 = Math.min(0.999, Math.max(0.001, input.p2 ?? 0.5));
    const diff = Math.abs(p2 - p1);
    if (diff < 0.005) return 0;
    const nArm = Math.max(2.0, totalN / 2.0);
    const pBar = 0.5 * (p1 + p2);
    const sdNull = Math.sqrt(2.0 * pBar * (1.0 - pBar));
    const sdAlt = Math.sqrt(p1 * (1.0 - p1) + p2 * (1.0 - p2));
    if (sdAlt <= 1e-9) return 1.0;
    const u = Math.sqrt(nArm);
    const sqrtNEff = Math.max(0.0, u - 1.0 / (u * diff));
    const zBeta = (sqrtNEff * diff - zAlpha * sdNull) / sdAlt;
    return Math.min(1, Math.max(0, normalCdf(zBeta)));
  }

  const hr = input.hazardRatio ?? 0.65;
  if (hr <= 0 || Math.abs(hr - 1.0) < 0.02) return 0;
  const evProb = Math.min(1.0, Math.max(0.05, input.eventProbability ?? 0.6));
  const k = Math.max(0.1, input.allocationRatio ?? 1.0);
  const events = totalN * evProb;
  const z = (Math.sqrt(k) / (1.0 + k)) * Math.abs(Math.log(hr)) * Math.sqrt(events) - zAlpha;
  return Math.min(1, Math.max(0, normalCdf(z)));
}

export function generatePowerCurve(
  input: ElberethInput,
  points = 25
): PowerCurvePoint[] {
  const count = Math.max(2, Math.min(200, Math.floor(points)));
  const res = calculateSampleSize(input);
  const maxN = Math.max(40, Math.ceil((res.valid ? res.enrolledN : 200) * 1.4));
  const out: PowerCurvePoint[] = [];
  for (let i = 1; i <= count; i++) {
    const totalN = Math.max(2, Math.round((i / count) * maxN));
    out.push({
      totalN,
      power: Number(computePowerForTotalN(input, totalN).toFixed(4)),
    });
  }
  return out;
}

function sanitizeIdentifier(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? "").trim().replace(/[^A-Za-z0-9_.]/g, "");
  if (!cleaned || cleaned === "." || /^[0-9]/.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

export interface CdiscSnippetOptions {
  dataset?: string;
  armColumn?: string;
  timeColumn?: string;
  eventColumn?: string;
  covariates?: string[];
}

export function generateCdiscSnippet(
  kind: CdiscTemplateKind,
  language: "r" | "python",
  opts: CdiscSnippetOptions = {}
): string {
  const df = sanitizeIdentifier(opts.dataset, "clinical_df");
  const arm = sanitizeIdentifier(opts.armColumn, "ARM");
  const aval = sanitizeIdentifier(opts.timeColumn, "AVAL");
  const ev = sanitizeIdentifier(opts.eventColumn, "EVENT");
  const covs = (opts.covariates ?? ["AGE", "SEX"])
    .map((c) => sanitizeIdentifier(c, ""))
    .filter(Boolean);

  if (language === "r") {
    if (kind === "adsl_table1") {
      return `\`\`\`{r cdisc-table1-demographics, message=FALSE, warning=FALSE}
# CDISC ADSL TABLE 1: Baseline Patient Demographics Stratified by ${arm}
if (requireNamespace("gtsummary", quietly = TRUE)) {
  ${df} |>
    gtsummary::tbl_summary(by = ${arm}, missing = "ifany") |>
    gtsummary::add_p() |>
    gtsummary::add_overall() |>
    gtsummary::bold_labels()
} else {
  print(by(${df}, ${df}[["${arm}"]], summary))
}
\`\`\`
`;
    }
    if (kind === "adtte_km") {
      return `\`\`\`{r cdisc-adtte-km, message=FALSE, warning=FALSE}
# CDISC ADTTE SURVIVAL ANALYSIS: Kaplan-Meier Curve
library(survival)
km_fit <- survfit(Surv(${aval}, ${ev}) ~ ${arm}, data = ${df})
print(km_fit)
plot(km_fit, col = c("#2563eb", "#dc2626"), lwd = 2,
     xlab = "Time", ylab = "Survival Probability",
     main = "Kaplan-Meier Survival Curve by ${arm}")
\`\`\`
`;
    }
    const rhs = [arm, ...covs].join(" + ");
    return `\`\`\`{r cdisc-cox-ph, message=FALSE, warning=FALSE}
# CDISC ADTTE COX PROPORTIONAL HAZARDS MODEL
library(survival)
cox_fit <- coxph(Surv(${aval}, ${ev}) ~ ${rhs}, data = ${df})
print(summary(cox_fit))
print(cox.zph(cox_fit))
\`\`\`
`;
  }

  // Python templates
  if (kind === "adsl_table1") {
    return `\`\`\`{python cdisc-table1-py}
# CDISC ADSL TABLE 1: Baseline Summary Stratified by ${arm}
import pandas as pd
from scipy import stats

summary_tbl = ${df}.groupby("${arm}")[["${aval}"]].agg(["count", "mean", "std", "median"])
print(summary_tbl)
groups = [g["${aval}"].dropna().to_numpy() for _, g in ${df}.groupby("${arm}")]
if len(groups) == 2:
    t_stat, p_val = stats.ttest_ind(groups[0], groups[1], equal_var=False)
    print(f"Welch t = {t_stat:.3f}, p = {p_val:.4g}")
\`\`\`
`;
  }
  if (kind === "adtte_km") {
    return `\`\`\`{python cdisc-adtte-km-py}
# CDISC ADTTE SURVIVAL ANALYSIS (lifelines Kaplan-Meier)
from lifelines import KaplanMeierFitter
import matplotlib.pyplot as plt

kmf = KaplanMeierFitter()
fig, ax = plt.subplots(figsize=(7, 5))
for grp_name, grp_df in ${df}.groupby("${arm}"):
    kmf.fit(grp_df["${aval}"], event_observed=grp_df["${ev}"], label=str(grp_name))
    kmf.plot_survival_function(ax=ax)
ax.set_xlabel("Time"); ax.set_ylabel("Survival Probability")
ax.set_title("Kaplan-Meier Survival Curve by ${arm}")
plt.tight_layout(); plt.show()
\`\`\`
`;
  }
  const cols = [aval, ev, arm, ...covs].map((c) => `"${c}"`).join(", ");
  return `\`\`\`{python cdisc-cox-ph-py}
# CDISC ADTTE COX PROPORTIONAL HAZARDS MODEL (lifelines)
import pandas as pd
from lifelines import CoxPHFitter

cph_df = pd.get_dummies(${df}[[${cols}]], columns=["${arm}"], drop_first=True)
cph = CoxPHFitter()
cph.fit(cph_df, duration_col="${aval}", event_col="${ev}")
cph.print_summary()
\`\`\`
`;
}
