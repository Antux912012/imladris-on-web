// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Dna,
  FlaskConical,
  Globe,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  analyzeOligo,
  calculateDdCt,
  calculateSampleSize,
  generateAlphaFoldSnippet,
  generateBioEntitySnippet,
  generateCdiscSnippet,
  generateGalaxySnippet,
  generatePowerCurve,
  type BioEntityRecord,
  type CdiscTemplateKind,
  type ElberethInput,
  type ElberethModel,
} from "@imladris/shared";
import { api, type AlphaFoldSummary, type GalaxyDataset, type GalaxyHistory } from "../lib/api";
import { useWorkspaceStore, type ScientificStudioTab } from "../state/workspaceStore";

function plddtBandColor(score: number): string {
  if (score >= 90) return "#0053d6";
  if (score >= 70) return "#65cbf3";
  if (score >= 50) return "#ffdb13";
  return "#ff7d45";
}

export function ScientificStudiosModal() {
  const {
    showScientificModal,
    setShowScientificModal,
    scientificInitialTab,
    insertIntoEditor,
    appendConsole,
  } = useWorkspaceStore();

  const [tab, setTab] = useState<ScientificStudioTab>(scientificInitialTab);

  useEffect(() => {
    if (showScientificModal) setTab(scientificInitialTab);
  }, [showScientificModal, scientificInitialTab]);

  useEffect(() => {
    if (!showScientificModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowScientificModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showScientificModal, setShowScientificModal]);

  // --- Elbereth state ---
  const [model, setModel] = useState<ElberethModel>("continuous");
  const [alpha, setAlpha] = useState(0.05);
  const [power, setPower] = useState(0.8);
  const [effectSize, setEffectSize] = useState(0.5);
  const [allocationRatio, setAllocationRatio] = useState(1.0);
  const [p1, setP1] = useState(0.3);
  const [p2, setP2] = useState(0.5);
  const [hazardRatio, setHazardRatio] = useState(0.65);
  const [eventProbability, setEventProbability] = useState(0.6);
  const [dropoutPercent, setDropoutPercent] = useState(10);
  const [cdiscKind, setCdiscKind] = useState<CdiscTemplateKind>("adsl_table1");
  const [cdiscDataset, setCdiscDataset] = useState("adsl_df");
  const [cdiscArm, setCdiscArm] = useState("ARM");
  const [cdiscTime, setCdiscTime] = useState("AVAL");
  const [cdiscEvent, setCdiscEvent] = useState("EVENT");

  const elberethInput: ElberethInput = useMemo(
    () => ({
      model,
      alpha,
      power,
      effectSize,
      allocationRatio,
      p1,
      p2,
      hazardRatio,
      eventProbability,
      dropoutPercent,
    }),
    [
      model,
      alpha,
      power,
      effectSize,
      allocationRatio,
      p1,
      p2,
      hazardRatio,
      eventProbability,
      dropoutPercent,
    ]
  );

  const elberethRes = useMemo(() => calculateSampleSize(elberethInput), [elberethInput]);
  const powerCurve = useMemo(() => generatePowerCurve(elberethInput, 30), [elberethInput]);

  // --- Yavanna state ---
  const [oligoSeq, setOligoSeq] = useState("5'-ATGGAGGAGCCGCAGTCAGATC-3'");
  const [naMm, setNaMm] = useState(50);
  const [ctTargetTreat, setCtTargetTreat] = useState(21.4);
  const [ctRefTreat, setCtRefTreat] = useState(18.2);
  const [ctTargetCtrl, setCtTargetCtrl] = useState(24.1);
  const [ctRefCtrl, setCtRefCtrl] = useState(18.4);
  const [bioDb, setBioDb] = useState<"uniprot" | "ensembl">("uniprot");
  const [bioQuery, setBioQuery] = useState("P04637");
  const [bioLoading, setBioLoading] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const [bioEntity, setBioEntity] = useState<BioEntityRecord | null>(null);

  const oligo = useMemo(() => analyzeOligo(oligoSeq, naMm), [oligoSeq, naMm]);
  const qpcr = useMemo(
    () => calculateDdCt(ctTargetTreat, ctRefTreat, ctTargetCtrl, ctRefCtrl),
    [ctTargetTreat, ctRefTreat, ctTargetCtrl, ctRefCtrl]
  );

  // --- Taniquetil (AlphaFold) state ---
  const [afQuery, setAfQuery] = useState("P04637");
  const [afLoading, setAfLoading] = useState(false);
  const [afError, setAfError] = useState<string | null>(null);
  const [afSummary, setAfSummary] = useState<AlphaFoldSummary | null>(null);

  // --- Arekyer (Galaxy Project) state (API key strictly in memory, NEVER localStorage) ---
  const [galaxyServer, setGalaxyServer] = useState("https://usegalaxy.eu");
  const [customGalaxyServer, setCustomGalaxyServer] = useState("");
  const [galaxyApiKey, setGalaxyApiKey] = useState("");
  const [galaxyHistories, setGalaxyHistories] = useState<GalaxyHistory[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState("");
  const [galaxyDatasets, setGalaxyDatasets] = useState<GalaxyDataset[]>([]);
  const [galaxyBusy, setGalaxyBusy] = useState(false);
  const [galaxyError, setGalaxyError] = useState<string | null>(null);

  if (!showScientificModal) return null;

  function injectAndToast(snippet: string, label: string) {
    insertIntoEditor(`\n${snippet}\n`);
    appendConsole("info", `Inserted ${label} into active editor.`);
  }

  async function handleBioLookup() {
    if (!bioQuery.trim()) return;
    setBioLoading(true);
    setBioError(null);
    try {
      const res =
        bioDb === "uniprot"
          ? await api.yavannaUniProt(bioQuery.trim())
          : await api.yavannaEnsembl(bioQuery.trim());
      setBioEntity(res.entity);
    } catch (err) {
      setBioError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setBioLoading(false);
    }
  }

  async function handleAlphaFoldLookup() {
    if (!afQuery.trim()) return;
    setAfLoading(true);
    setAfError(null);
    try {
      const res = await api.taniquetilAlphaFold(afQuery.trim());
      setAfSummary(res);
    } catch (err) {
      setAfError(err instanceof Error ? err.message : "AlphaFold lookup failed");
    } finally {
      setAfLoading(false);
    }
  }

  const effectiveGalaxyUrl =
    galaxyServer === "custom" ? customGalaxyServer.trim() : galaxyServer;

  async function handleGalaxyConnect() {
    if (!effectiveGalaxyUrl || !galaxyApiKey.trim()) {
      setGalaxyError("Provide both a valid HTTPS Galaxy server URL and an API key.");
      return;
    }
    setGalaxyBusy(true);
    setGalaxyError(null);
    try {
      const res = await api.arekyerHistories(effectiveGalaxyUrl, galaxyApiKey.trim());
      setGalaxyHistories(res.histories);
      if (res.histories[0]) {
        setSelectedHistoryId(res.histories[0].id);
        const ds = await api.arekyerDatasets(
          effectiveGalaxyUrl,
          galaxyApiKey.trim(),
          res.histories[0].id
        );
        setGalaxyDatasets(ds.datasets);
      } else {
        setGalaxyDatasets([]);
      }
    } catch (err) {
      setGalaxyError(err instanceof Error ? err.message : "Galaxy connection failed");
    } finally {
      setGalaxyBusy(false);
    }
  }

  async function handleSelectGalaxyHistory(historyId: string) {
    setSelectedHistoryId(historyId);
    if (!historyId || !effectiveGalaxyUrl || !galaxyApiKey.trim()) return;
    setGalaxyBusy(true);
    setGalaxyError(null);
    try {
      const ds = await api.arekyerDatasets(
        effectiveGalaxyUrl,
        galaxyApiKey.trim(),
        historyId
      );
      setGalaxyDatasets(ds.datasets);
    } catch (err) {
      setGalaxyError(err instanceof Error ? err.message : "Failed to load datasets");
    } finally {
      setGalaxyBusy(false);
    }
  }

  // SVG Power Curve geometry
  const maxCurveN = Math.max(10, powerCurve[powerCurve.length - 1]?.totalN ?? 100);
  const svgW = 440;
  const svgH = 165;
  const padL = 38;
  const padR = 14;
  const padT = 12;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const curvePolyline = powerCurve
    .map((pt) => {
      const x = padL + (pt.totalN / maxCurveN) * plotW;
      const y = padT + (1 - pt.power) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const targetY = padT + (1 - power) * plotH;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowScientificModal(false)}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{
            backgroundColor: "var(--bg-header)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <FlaskConical className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Scientific &amp; Clinical Studios</span>
          </div>
          <button
            type="button"
            onClick={() => setShowScientificModal(false)}
            aria-label="Close"
            className="ui-hover rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4 Studio Tabs */}
        <div
          className="no-scrollbar flex items-center gap-1 overflow-x-auto px-4 py-2 text-xs"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "elbereth" as const, label: "Elbereth (ICH E9 Biostats)", icon: Activity },
              { id: "yavanna" as const, label: "Yavanna (Bio-Entity & qPCR)", icon: Dna },
              { id: "taniquetil" as const, label: "Taniquetil (AlphaFold)", icon: Sparkles },
              { id: "arekyer" as const, label: "Arekyer (Galaxy Bridge)", icon: Globe },
            ]
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 font-medium"
                style={{
                  backgroundColor: tab === t.id ? "var(--bg-surface)" : "transparent",
                  color: tab === t.id ? "var(--accent)" : "var(--fg-muted)",
                  border:
                    tab === t.id
                      ? "1px solid var(--border-subtle)"
                      : "1px solid transparent",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {/* TAB 1: ELBERETH */}
          {tab === "elbereth" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-6">
                <div className="text-xs font-semibold uppercase" style={{ color: "var(--accent)" }}>
                  ICH E9 Power &amp; Sample Size Specification
                </div>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value as ElberethModel)}
                  className="ui-control w-full rounded-md px-2.5 py-1.5 text-xs font-medium"
                >
                  <option value="continuous">Two-Sample Continuous (t-Test / Cohen&apos;s d)</option>
                  <option value="proportions">Two-Sample Proportions (Casagrande-Pike)</option>
                  <option value="survival">Time-to-Event Survival (Schoenfeld Log-Rank HR)</option>
                </select>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span>Two-Sided α</span>
                    <select
                      value={alpha}
                      onChange={(e) => setAlpha(Number.parseFloat(e.target.value))}
                      className="ui-control w-full rounded-md px-2 py-1 text-xs"
                    >
                      <option value={0.05}>0.05</option>
                      <option value={0.01}>0.01</option>
                      <option value={0.005}>0.005</option>
                      <option value={0.001}>0.001</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span>Target Power (1 − β)</span>
                    <input
                      type="number"
                      min={0.5}
                      max={0.99}
                      step={0.05}
                      value={power}
                      onChange={(e) => setPower(Number.parseFloat(e.target.value || "0.8"))}
                      className="ui-control w-full rounded-md px-2 py-1 text-xs"
                    />
                  </label>

                  {model === "continuous" && (
                    <>
                      <label className="space-y-1">
                        <span>Effect Size (Cohen&apos;s d)</span>
                        <input
                          type="number"
                          min={0.05}
                          max={5}
                          step={0.05}
                          value={effectSize}
                          onChange={(e) =>
                            setEffectSize(Number.parseFloat(e.target.value || "0.5"))
                          }
                          className="ui-control w-full rounded-md px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Allocation Ratio (n₂/n₁)</span>
                        <input
                          type="number"
                          min={0.2}
                          max={5}
                          step={0.25}
                          value={allocationRatio}
                          onChange={(e) =>
                            setAllocationRatio(Number.parseFloat(e.target.value || "1"))
                          }
                          className="ui-control w-full rounded-md px-2 py-1 text-xs"
                        />
                      </label>
                    </>
                  )}

                  {model === "proportions" && (
                    <>
                      <label className="space-y-1">
                        <span>Control Proportion (p₁)</span>
                        <input
                          type="number"
                          min={0.01}
                          max={0.99}
                          step={0.05}
                          value={p1}
                          onChange={(e) => setP1(Number.parseFloat(e.target.value || "0.3"))}
                          className="ui-control w-full rounded-md px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Treatment Proportion (p₂)</span>
                        <input
                          type="number"
                          min={0.01}
                          max={0.99}
                          step={0.05}
                          value={p2}
                          onChange={(e) => setP2(Number.parseFloat(e.target.value || "0.5"))}
                          className="ui-control w-full rounded-md px-2 py-1 text-xs"
                        />
                      </label>
                    </>
                  )}

                  {model === "survival" && (
                    <>
                      <label className="space-y-1">
                        <span>Hazard Ratio (HR)</span>
                        <input
                          type="number"
                          min={0.1}
                          max={3}
                          step={0.05}
                          value={hazardRatio}
                          onChange={(e) =>
                            setHazardRatio(Number.parseFloat(e.target.value || "0.65"))
                          }
                          className="ui-control w-full rounded-md px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Event Probability P(event)</span>
                        <input
                          type="number"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={eventProbability}
                          onChange={(e) =>
                            setEventProbability(Number.parseFloat(e.target.value || "0.6"))
                          }
                          className="ui-control w-full rounded-md px-2 py-1 text-xs"
                        />
                      </label>
                    </>
                  )}

                  <label className="col-span-2 space-y-1">
                    <span>Attrition / Dropout Rate (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={1}
                      value={dropoutPercent}
                      onChange={(e) =>
                        setDropoutPercent(Number.parseFloat(e.target.value || "0"))
                      }
                      className="ui-control w-full rounded-md px-2 py-1 text-xs"
                    />
                  </label>
                </div>

                {/* Result summary cards */}
                <div className="grid grid-cols-3 gap-2">
                  <div
                    className="rounded-lg p-2.5 text-center"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
                      Evaluable N
                    </div>
                    <div className="font-mono text-base font-bold">
                      {elberethRes.valid ? elberethRes.evaluableN : "—"}
                    </div>
                  </div>
                  <div
                    className="rounded-lg p-2.5 text-center"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
                      Enrolled N
                    </div>
                    <div className="font-mono text-base font-bold" style={{ color: "var(--accent)" }}>
                      {elberethRes.valid ? elberethRes.enrolledN : "—"}
                    </div>
                  </div>
                  <div
                    className="rounded-lg p-2.5 text-center"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
                      {model === "survival" ? "Events (D)" : "Arms (n₁ / n₂)"}
                    </div>
                    <div className="font-mono text-sm font-bold">
                      {elberethRes.valid
                        ? model === "survival"
                          ? elberethRes.requiredEvents
                          : `${elberethRes.n1} / ${elberethRes.n2}`
                        : "—"}
                    </div>
                  </div>
                </div>

                {elberethRes.error && (
                  <div className="text-xs" style={{ color: "var(--danger)" }}>
                    {elberethRes.error}
                  </div>
                )}

                <button
                  type="button"
                  disabled={!elberethRes.valid}
                  onClick={() => injectAndToast(elberethRes.sapMarkdown, "ICH E9 SAP Table")}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Plus className="h-3.5 w-3.5" /> Insert ICH E9 SAP Specification into Document
                </button>
              </div>

              <div className="space-y-4 lg:col-span-6">
                {/* Interactive SVG Power Curve */}
                <div
                  className="rounded-xl p-3"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                    <span>Statistical Power Curve (1 − β vs. Total N)</span>
                    <span className="font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>
                      α = {alpha}
                    </span>
                  </div>
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-44 w-full">
                    {/* Gridlines */}
                    {[0.2, 0.5, 0.8, 1.0].map((v) => {
                      const y = padT + (1 - v) * plotH;
                      return (
                        <g key={v}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={svgW - padR}
                            y2={y}
                            stroke="var(--border-subtle)"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={padL - 5}
                            y={y + 3}
                            textAnchor="end"
                            fontSize="9"
                            fill="var(--fg-muted)"
                          >
                            {Math.round(v * 100)}%
                          </text>
                        </g>
                      );
                    })}
                    {/* Target Power Line */}
                    <line
                      x1={padL}
                      y1={targetY}
                      x2={svgW - padR}
                      y2={targetY}
                      stroke="var(--success)"
                      strokeWidth="1.2"
                      strokeDasharray="4 2"
                    />
                    {/* Power Curve */}
                    <polyline
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2.2"
                      points={curvePolyline}
                    />
                    {/* X-Axis Labels */}
                    {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                      const x = padL + frac * plotW;
                      const nVal = Math.round(frac * maxCurveN);
                      return (
                        <text
                          key={frac}
                          x={x}
                          y={svgH - 6}
                          textAnchor="middle"
                          fontSize="9"
                          fill="var(--fg-muted)"
                        >
                          N={nVal}
                        </text>
                      );
                    })}
                  </svg>
                </div>

                {/* CDISC Code Synthesizer */}
                <div
                  className="space-y-2.5 rounded-xl p-3"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="text-xs font-semibold">CDISC Clinical Code Synthesizer</div>
                  <select
                    value={cdiscKind}
                    onChange={(e) => setCdiscKind(e.target.value as CdiscTemplateKind)}
                    className="ui-control w-full rounded-md px-2 py-1 text-xs"
                  >
                    <option value="adsl_table1">CDISC ADSL Table 1 (Demographics)</option>
                    <option value="adtte_km">CDISC ADTTE Kaplan-Meier Survival</option>
                    <option value="cox_ph">CDISC ADTTE Cox Proportional Hazards</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <input
                      type="text"
                      value={cdiscDataset}
                      onChange={(e) => setCdiscDataset(e.target.value)}
                      placeholder="Dataset (adsl_df)"
                      className="ui-control rounded px-2 py-1 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={cdiscArm}
                      onChange={(e) => setCdiscArm(e.target.value)}
                      placeholder="Arm column (ARM)"
                      className="ui-control rounded px-2 py-1 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={cdiscTime}
                      onChange={(e) => setCdiscTime(e.target.value)}
                      placeholder="Time/Outcome (AVAL)"
                      className="ui-control rounded px-2 py-1 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={cdiscEvent}
                      onChange={(e) => setCdiscEvent(e.target.value)}
                      placeholder="Event column (EVENT)"
                      className="ui-control rounded px-2 py-1 font-mono text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        injectAndToast(
                          generateCdiscSnippet(cdiscKind, "r", {
                            dataset: cdiscDataset,
                            armColumn: cdiscArm,
                            timeColumn: cdiscTime,
                            eventColumn: cdiscEvent,
                          }),
                          "CDISC R chunk"
                        )
                      }
                      className="flex-1 rounded-md py-1.5 text-xs font-semibold"
                      style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                    >
                      + Insert R Chunk
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        injectAndToast(
                          generateCdiscSnippet(cdiscKind, "python", {
                            dataset: cdiscDataset,
                            armColumn: cdiscArm,
                            timeColumn: cdiscTime,
                            eventColumn: cdiscEvent,
                          }),
                          "CDISC Python chunk"
                        )
                      }
                      className="ui-control flex-1 rounded-md py-1.5 text-xs font-semibold"
                    >
                      + Insert Python Chunk
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: YAVANNA */}
          {tab === "yavanna" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Oligo Calculator */}
              <div
                className="space-y-3 rounded-xl p-3.5"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="text-xs font-semibold uppercase" style={{ color: "var(--accent)" }}>
                  RT-qPCR Oligonucleotide Calculator
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={oligoSeq}
                    onChange={(e) => setOligoSeq(e.target.value)}
                    placeholder="5'-ATGGAGGAGCCGCAGTCAGATC-3'"
                    className="ui-control flex-1 rounded-md px-2.5 py-1.5 font-mono text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={naMm}
                    onChange={(e) => setNaMm(Number.parseFloat(e.target.value || "50"))}
                    title="Na+ (mM)"
                    className="ui-control w-20 rounded-md px-2 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded p-2" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <span style={{ color: "var(--fg-muted)" }}>Length: </span>
                    <strong className="font-mono">{oligo.length} nt</strong>
                  </div>
                  <div className="rounded p-2" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <span style={{ color: "var(--fg-muted)" }}>GC%: </span>
                    <strong className="font-mono">{oligo.gcPercent.toFixed(1)}%</strong>
                  </div>
                  <div className="rounded p-2" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <span style={{ color: "var(--fg-muted)" }}>Tm: </span>
                    <strong className="font-mono">{oligo.tmCelsius.toFixed(1)} °C</strong>
                  </div>
                  <div className="rounded p-2" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <span style={{ color: "var(--fg-muted)" }}>MW: </span>
                    <strong className="font-mono">{oligo.molecularWeightDa.toFixed(1)} Da</strong>
                  </div>
                </div>
                <div
                  className="truncate rounded p-2 font-mono text-[11px]"
                  style={{ backgroundColor: "var(--bg-surface)" }}
                >
                  RevComp: 5&apos;-{oligo.reverseComplement || "—"}-3&apos;
                </div>
                <button
                  type="button"
                  disabled={!oligo.markdownTable}
                  onClick={() => injectAndToast(oligo.markdownTable, "Oligo Markdown Table")}
                  className="w-full rounded-md py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  + Insert Oligo Spec Table
                </button>

                {/* ΔΔCt Fold Change */}
                <div className="pt-2" style={{ borderTop: "1px solid var(--border-subtle)" }}>
                  <div className="mb-2 text-xs font-semibold">
                    Livak 2^(-ΔΔCt) Relative Quantification
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-0.5">
                      <span className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                        Target Ct (Treat)
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        value={ctTargetTreat}
                        onChange={(e) => setCtTargetTreat(Number.parseFloat(e.target.value || "0"))}
                        className="ui-control w-full rounded px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                        Reference Ct (Treat)
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        value={ctRefTreat}
                        onChange={(e) => setCtRefTreat(Number.parseFloat(e.target.value || "0"))}
                        className="ui-control w-full rounded px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                        Target Ct (Control)
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        value={ctTargetCtrl}
                        onChange={(e) => setCtTargetCtrl(Number.parseFloat(e.target.value || "0"))}
                        className="ui-control w-full rounded px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                        Reference Ct (Control)
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        value={ctRefCtrl}
                        onChange={(e) => setCtRefCtrl(Number.parseFloat(e.target.value || "0"))}
                        className="ui-control w-full rounded px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="mt-2 flex items-center justify-between rounded p-2 text-xs" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <span>
                      ΔΔCt = <strong className="font-mono">{qpcr.deltaDeltaCt}</strong>
                    </span>
                    <span>
                      Fold Change ={" "}
                      <strong className="font-mono" style={{ color: "var(--accent)" }}>
                        {qpcr.foldChange.toFixed(2)}×
                      </strong>
                    </span>
                    <span>
                      log₂FC = <strong className="font-mono">{qpcr.log2FoldChange}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* UniProtKB & Multi-Species Ensembl Resolver */}
              <div
                className="space-y-3 rounded-xl p-3.5"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="text-xs font-semibold uppercase" style={{ color: "var(--accent)" }}>
                  UniProtKB &amp; Multi-Species Ensembl Resolver
                </div>
                <div className="flex gap-2">
                  <select
                    value={bioDb}
                    onChange={(e) => setBioDb(e.target.value as "uniprot" | "ensembl")}
                    className="ui-control rounded-md px-2 py-1.5 text-xs"
                  >
                    <option value="uniprot">UniProtKB</option>
                    <option value="ensembl">Ensembl (species:symbol)</option>
                  </select>
                  <input
                    type="text"
                    value={bioQuery}
                    onChange={(e) => setBioQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && void handleBioLookup()}
                    placeholder={
                      bioDb === "uniprot"
                        ? "P04637 or TP53_HUMAN"
                        : "BRCA1 or mus_musculus:Tp53"
                    }
                    className="ui-control flex-1 rounded-md px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={bioLoading}
                    onClick={() => void handleBioLookup()}
                    className="flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                  >
                    <Search className="h-3.5 w-3.5" />
                    {bioLoading ? "..." : "Resolve"}
                  </button>
                </div>

                {bioError && (
                  <div className="text-xs" style={{ color: "var(--danger)" }}>
                    {bioError}
                  </div>
                )}

                {bioEntity ? (
                  <div
                    className="space-y-2 rounded-lg p-3 text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="font-semibold">
                      {bioEntity.name} ({bioEntity.symbol})
                    </div>
                    <div className="font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>
                      {bioEntity.database}:{bioEntity.id} · {bioEntity.organism}
                    </div>
                    <div className="text-[11px]">{bioEntity.spec}</div>
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          injectAndToast(
                            generateBioEntitySnippet(bioEntity, "markdown"),
                            "Bio-Entity Badge"
                          )
                        }
                        className="ui-control rounded px-2.5 py-1 text-[11px] font-medium"
                      >
                        + Markdown Badge
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          injectAndToast(
                            generateBioEntitySnippet(bioEntity, "r"),
                            "Yavanna R chunk"
                          )
                        }
                        className="rounded px-2.5 py-1 text-[11px] font-medium"
                        style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                      >
                        + R Chunk
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          injectAndToast(
                            generateBioEntitySnippet(bioEntity, "python"),
                            "Yavanna Python chunk"
                          )
                        }
                        className="ui-control rounded px-2.5 py-1 text-[11px] font-medium"
                      >
                        + Python Chunk
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
                    Enter a UniProt accession (e.g. <code>P04637</code>) or Ensembl gene
                    symbol (e.g. <code>BRCA1</code>, <code>mus_musculus:Tp53</code>) to
                    resolve live provenance metadata and inject reproducible R/Python chunks.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: TANIQUETIL (ALPHAFOLD) */}
          {tab === "taniquetil" && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={afQuery}
                  onChange={(e) => setAfQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void handleAlphaFoldLookup()}
                  placeholder="UniProt Accession (e.g. P04637, P01308, Q9Y6K9)"
                  className="ui-control flex-1 rounded-md px-3 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  disabled={afLoading}
                  onClick={() => void handleAlphaFoldLookup()}
                  className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Search className="h-3.5 w-3.5" />
                  {afLoading ? "Fetching..." : "Fetch AlphaFold DB"}
                </button>
              </div>

              {afError && (
                <div className="text-xs" style={{ color: "var(--danger)" }}>
                  {afError}
                </div>
              )}

              {afSummary && (
                <div
                  className="space-y-3 rounded-xl p-4"
                  style={{
                    backgroundColor: "var(--bg-window)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold">
                        {afSummary.entryId} — {afSummary.gene || afSummary.uniprotAccession}
                      </div>
                      <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                        {afSummary.organism} · {afSummary.sequenceLength} residues · Mean pLDDT:{" "}
                        <strong>{afSummary.meanPlddt.toFixed(1)}</strong>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          injectAndToast(
                            generateAlphaFoldSnippet(afSummary.uniprotAccession, "r"),
                            "AlphaFold R (bio3d) chunk"
                          )
                        }
                        className="rounded-md px-3 py-1.5 text-xs font-semibold"
                        style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                      >
                        + Insert R (bio3d)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          injectAndToast(
                            generateAlphaFoldSnippet(afSummary.uniprotAccession, "python"),
                            "AlphaFold Python (biotite) chunk"
                          )
                        }
                        className="ui-control rounded-md px-3 py-1.5 text-xs font-semibold"
                      >
                        + Insert Python (biotite)
                      </button>
                    </div>
                  </div>

                  {/* Global pLDDT fraction distribution SVG track */}
                  <div>
                    <div className="mb-1 text-xs font-medium">
                      Global pLDDT Confidence Distribution (Summary Fractions)
                    </div>
                    <svg viewBox="0 0 600 120" className="h-32 w-full rounded-lg" style={{ backgroundColor: "var(--bg-surface)" }}>
                      {[50, 70, 90].map((th) => {
                        const y = 105 - th;
                        return (
                          <g key={th}>
                            <line
                              x1={26}
                              y1={y}
                              x2={590}
                              y2={y}
                              stroke="var(--border-subtle)"
                              strokeDasharray="3 3"
                            />
                            <text x={22} y={y + 3} textAnchor="end" fontSize="8" fill="var(--fg-muted)">
                              {th}
                            </text>
                          </g>
                        );
                      })}
                      {afSummary.plddtPerResidue.map((score, idx, arr) => {
                        const barW = Math.max(1.5, 560 / Math.max(1, arr.length));
                        const x = 28 + (idx / Math.max(1, arr.length)) * 560;
                        const h = Math.max(2, score);
                        return (
                          <rect
                            key={idx}
                            x={x}
                            y={105 - h}
                            width={barW}
                            height={h}
                            fill={plddtBandColor(score)}
                          >
                            <title>{`Bin ${idx + 1}: pLDDT ${score.toFixed(1)}`}</title>
                          </rect>
                        );
                      })}
                    </svg>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[11px]" style={{ color: "var(--fg-muted)" }}>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "#0053d6" }} />
                        Very high (&gt;90)
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "#65cbf3" }} />
                        Confident (70–90)
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "#ffdb13" }} />
                        Low (50–70)
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "#ff7d45" }} />
                        Very low (&lt;50)
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {!afSummary && (
                <div className="flex items-center justify-between rounded-xl p-3 text-xs" style={{ backgroundColor: "var(--bg-window)", border: "1px solid var(--border-subtle)" }}>
                  <span style={{ color: "var(--fg-muted)" }}>
                    Or immediately scaffold structural analysis code for <strong>{afQuery || "P04637"}</strong>:
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        injectAndToast(
                          generateAlphaFoldSnippet(afQuery || "P04637", "r"),
                          "AlphaFold R chunk"
                        )
                      }
                      className="ui-control rounded px-2.5 py-1 text-xs"
                    >
                      + R (bio3d)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        injectAndToast(
                          generateAlphaFoldSnippet(afQuery || "P04637", "python"),
                          "AlphaFold Python chunk"
                        )
                      }
                      className="ui-control rounded px-2.5 py-1 text-xs"
                    >
                      + Python (biotite)
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: AREKYER (GALAXY PROJECT BRIDGE) */}
          {tab === "arekyer" && (
            <div className="space-y-3">
              <div
                className="grid grid-cols-1 gap-2.5 rounded-xl p-3.5 sm:grid-cols-12"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-medium">Galaxy Instance</label>
                  <select
                    value={galaxyServer}
                    onChange={(e) => setGalaxyServer(e.target.value)}
                    className="ui-control w-full rounded-md px-2 py-1.5 text-xs"
                  >
                    <option value="https://usegalaxy.eu">UseGalaxy.eu (Europe)</option>
                    <option value="https://usegalaxy.org">UseGalaxy.org (Main US)</option>
                    <option value="https://usegalaxy.org.au">UseGalaxy.org.au (Australia)</option>
                    <option value="custom">Custom HTTPS Galaxy...</option>
                  </select>
                </div>
                {galaxyServer === "custom" && (
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-medium">Custom HTTPS URL</label>
                    <input
                      type="url"
                      value={customGalaxyServer}
                      onChange={(e) => setCustomGalaxyServer(e.target.value)}
                      placeholder="https://galaxy.myinst.org"
                      className="ui-control w-full rounded-md px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
                <div className={galaxyServer === "custom" ? "sm:col-span-4" : "sm:col-span-5"}>
                  <label className="mb-1 block text-[11px] font-medium">
                    Galaxy API Key (memory-only, never stored)
                  </label>
                  <input
                    type="password"
                    autoComplete="off"
                    value={galaxyApiKey}
                    onChange={(e) => setGalaxyApiKey(e.target.value)}
                    placeholder="Paste your Galaxy API key"
                    className="ui-control w-full rounded-md px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className={galaxyServer === "custom" ? "sm:col-span-12" : "flex items-end sm:col-span-3"}>
                  <button
                    type="button"
                    disabled={galaxyBusy}
                    onClick={() => void handleGalaxyConnect()}
                    className="w-full rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                  >
                    {galaxyBusy ? "Connecting..." : "Connect & List Histories"}
                  </button>
                </div>
              </div>

              {galaxyError && (
                <div className="text-xs" style={{ color: "var(--danger)" }}>
                  {galaxyError}
                </div>
              )}

              {galaxyHistories.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium">History:</span>
                    <select
                      value={selectedHistoryId}
                      onChange={(e) => void handleSelectGalaxyHistory(e.target.value)}
                      className="ui-control flex-1 rounded-md px-2.5 py-1 text-xs"
                    >
                      {galaxyHistories.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.id})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div
                    className="max-h-64 divide-y overflow-y-auto rounded-xl"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    {galaxyDatasets.length === 0 ? (
                      <div className="p-4 text-center text-xs" style={{ color: "var(--fg-muted)" }}>
                        No datasets found in this Galaxy history.
                      </div>
                    ) : (
                      galaxyDatasets.map((ds) => (
                        <div
                          key={ds.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{ds.name}</div>
                            <div className="font-mono text-[10px]" style={{ color: "var(--fg-muted)" }}>
                              ID: {ds.id} · {ds.extension ?? "tabular"} · {ds.state ?? "ok"}
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                injectAndToast(
                                  generateGalaxySnippet(
                                    effectiveGalaxyUrl,
                                    ds.id,
                                    ds.name,
                                    "r",
                                    selectedHistoryId
                                  ),
                                  `Galaxy R chunk (${ds.name})`
                                )
                              }
                              className="rounded px-2 py-1 text-[11px] font-semibold"
                              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                            >
                              + R (httr2)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                injectAndToast(
                                  generateGalaxySnippet(
                                    effectiveGalaxyUrl,
                                    ds.id,
                                    ds.name,
                                    "python",
                                    selectedHistoryId
                                  ),
                                  `Galaxy Python chunk (${ds.name})`
                                )
                              }
                              className="ui-control rounded px-2 py-1 text-[11px] font-semibold"
                            >
                              + Python
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
