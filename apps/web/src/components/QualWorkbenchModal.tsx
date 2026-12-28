// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Download,
  EyeOff,
  FileSpreadsheet,
  Network,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  buildQualNetwork,
  computeQualBiostats,
  computeSdvHashSync,
  exportEvidenceMatrix,
  parseFromCx2,
  parseFromGraphML,
  serializeToCx2,
  serializeToGraphML,
  wrapQualSpan,
  type QualAuditEntry,
  type QualBiostatReport,
  type QualCode,
  type QualGraph,
  type QualSegment,
} from "@imladris/shared";
import { api } from "../lib/api";
import { useWorkspaceStore, type QualTab } from "../state/workspaceStore";

function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const DEFAULT_CODE_COLORS = [
  "#3584e4",
  "#26a269",
  "#e66100",
  "#9141ac",
  "#c01c28",
  "#2190a4",
  "#e5a50a",
];

export function QualWorkbenchModal() {
  const {
    showQualModal,
    setShowQualModal,
    qualInitialTab,
    activeWorkspace,
    activeFilePath,
    docContent,
    user,
    getEditorSelection,
    replaceEditorSelection,
    insertIntoEditor,
    jumpToEditorLine,
    appendConsole,
  } = useWorkspaceStore();

  const [tab, setTab] = useState<QualTab>(qualInitialTab);
  const [codes, setCodes] = useState<QualCode[]>([]);
  const [segments, setSegments] = useState<QualSegment[]>([]);
  const [biostats, setBiostats] = useState<QualBiostatReport | null>(null);
  const [auditEntries, setAuditEntries] = useState<QualAuditEntry[]>([]);
  const [blindedMode, setBlindedMode] = useState(false);
  const [matrixFilterCode, setMatrixFilterCode] = useState("");
  const [matrixSearch, setMatrixSearch] = useState("");
  const [graphMode, setGraphMode] = useState<"cooccurrence" | "bipartite">("cooccurrence");
  const [customGraph, setCustomGraph] = useState<QualGraph | null>(null);
  const [graphZoom, setGraphZoom] = useState(1);
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const [nodeOverrides, setNodeOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [cyrestStatus, setCyrestStatus] = useState<string | null>(null);

  // New code form
  const [newCodeId, setNewCodeId] = useState("");
  const [newCodeLabel, setNewCodeLabel] = useState("");
  const [newCodeParent, setNewCodeParent] = useState("");
  const [newCodeDomain, setNewCodeDomain] = useState("clinical");
  const [newCodeColor, setNewCodeColor] = useState(DEFAULT_CODE_COLORS[0]!);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (showQualModal) setTab(qualInitialTab);
  }, [showQualModal, qualInitialTab]);

  useEffect(() => {
    if (!showQualModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowQualModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showQualModal, setShowQualModal]);

  const loadAll = useCallback(async () => {
    if (!activeWorkspace || !showQualModal) return;
    setBusy(true);
    try {
      const [cRes, sRes, bRes, aRes] = await Promise.all([
        api.qualListCodes(activeWorkspace.id),
        api.qualListSegments(activeWorkspace.id, blindedMode),
        api.qualGetBiostats(activeWorkspace.id, blindedMode),
        api.qualGetAudit(activeWorkspace.id),
      ]);
      setCodes(cRes.codes);
      setSegments(sRes.segments);
      setBiostats(bRes);
      setAuditEntries(aRes.entries);
      setStatusMsg(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to load qualitative workspace");
    } finally {
      setBusy(false);
    }
  }, [activeWorkspace?.id, showQualModal, blindedMode]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const currentCoderId = user?.displayName || user?.email || "coder-1";

  const visibleSegments = useMemo(() => {
    return segments.filter((seg) => {
      if (blindedMode && seg.coderId && seg.coderId !== currentCoderId) return false;
      if (matrixFilterCode && seg.codeId !== matrixFilterCode) return false;
      if (matrixSearch.trim()) {
        const q = matrixSearch.trim().toLowerCase();
        return (
          seg.excerpt.toLowerCase().includes(q) ||
          seg.codeId.toLowerCase().includes(q) ||
          seg.docPath.toLowerCase().includes(q) ||
          seg.coderId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [segments, blindedMode, currentCoderId, matrixFilterCode, matrixSearch]);

  const effectiveBiostats = useMemo(() => {
    if (blindedMode) return computeQualBiostats(visibleSegments);
    return biostats ?? computeQualBiostats(segments);
  }, [blindedMode, visibleSegments, biostats, segments]);

  const activeGraph = useMemo<QualGraph>(() => {
    if (customGraph) return customGraph;
    return buildQualNetwork(codes, visibleSegments, graphMode);
  }, [customGraph, codes, visibleSegments, graphMode]);

  if (!showQualModal) return null;

  async function handleCreateCode(e: React.FormEvent) {
    e.preventDefault();
    if (!activeWorkspace || !newCodeLabel.trim()) return;
    const id =
      newCodeId.trim() ||
      newCodeLabel
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .slice(0, 24);
    try {
      await api.qualCreateCode(activeWorkspace.id, {
        id,
        label: newCodeLabel.trim(),
        color: newCodeColor,
        domain: newCodeDomain.trim() || "clinical",
        parentId: newCodeParent || null,
      });
      setNewCodeId("");
      setNewCodeLabel("");
      setNewCodeParent("");
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to add code");
    }
  }

  async function handleDeleteCode(codeId: string) {
    if (!activeWorkspace) return;
    try {
      await api.qualDeleteCode(activeWorkspace.id, codeId);
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to delete code");
    }
  }

  function handleWrapSelectionWithCode(code: QualCode) {
    const sel = getEditorSelection();
    const text = sel.text.trim() || "coded participant quote";
    const wrapped = wrapQualSpan(text, {
      codeId: code.id,
      coderId: currentCoderId,
      domain: code.domain || "clinical",
      createdUtc: new Date().toISOString(),
    });
    if (sel.text.trim()) {
      replaceEditorSelection(wrapped);
    } else {
      insertIntoEditor(wrapped);
    }
    appendConsole("info", `Wrapped selection with {.qual code="${code.id}"}.`);
    setStatusMsg(`Applied code "${code.label}" (${code.id}). Click "Sync Spans" to index.`);
  }

  async function handleSyncActiveDoc() {
    if (!activeWorkspace || !activeFilePath) {
      setStatusMsg("Open a document first to sync {.qual} spans.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.qualSyncSpans(activeWorkspace.id, activeFilePath, docContent);
      setStatusMsg(
        `Synced ${res.syncedCount} qualitative span(s) from ${activeFilePath} with SHA-256 SDV verification.`
      );
      await loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to sync spans");
    } finally {
      setBusy(false);
    }
  }

  async function handleImportNetworkFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = file.name.toLowerCase().endsWith(".graphml")
        ? parseFromGraphML(text)
        : parseFromCx2(text);
      setCustomGraph(parsed);
      setNodeOverrides({});
      setStatusMsg(
        `Imported network "${parsed.name}" (${parsed.nodes.length} nodes, ${parsed.edges.length} edges).`
      );
      if (activeWorkspace) {
        await api
          .qualImportNetwork(
            activeWorkspace.id,
            file.name.toLowerCase().endsWith(".graphml") ? "graphml" : "cx2",
            text
          )
          .catch(() => {});
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Network import failed");
    } finally {
      e.target.value = "";
    }
  }

  async function handlePushCyRest() {
    setCyrestStatus("Connecting to local Cytoscape (http://localhost:1234/v1/networks)...");
    try {
      const cx2Payload = serializeToCx2(activeGraph, activeGraph.name || "Imladris Qual Network");
      const resp = await fetch("http://localhost:1234/v1/networks?format=cx2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: cx2Payload,
      });
      if (!resp.ok) throw new Error(`CyREST HTTP ${resp.status}`);
      setCyrestStatus("Pushed CX2 network to local Cytoscape Desktop successfully!");
    } catch (err) {
      setCyrestStatus(
        `Local CyREST unavailable (${err instanceof Error ? err.message : "unreachable"}). Download CX2/GraphML to import manually.`
      );
    }
  }

  // Graph coordinate mapper
  const graphCoords = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    const n = Math.max(1, activeGraph.nodes.length);
    activeGraph.nodes.forEach((node, idx) => {
      const ov = nodeOverrides[node.id];
      if (ov) {
        map[node.id] = ov;
      } else if (Number.isFinite(node.x) && Number.isFinite(node.y) && (node.x !== 0 || node.y !== 0)) {
        map[node.id] = {
          x: Math.max(50, Math.min(590, 320 + node.x * 0.6)),
          y: Math.max(40, Math.min(320, 180 + node.y * 0.6)),
        };
      } else {
        const angle = (2 * Math.PI * idx) / n;
        map[node.id] = {
          x: 320 + Math.cos(angle) * 130,
          y: 180 + Math.sin(angle) * 110,
        };
      }
    });
    return map;
  }, [activeGraph.nodes, nodeOverrides]);

  const docSdvHash = computeSdvHashSync(docContent).slice(0, 12);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowQualModal(false)}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
          style={{
            backgroundColor: "var(--bg-header)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <Network className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Qualitative Analysis &amp; Cytoscape Workbench</span>
            <span
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px]"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--success)",
                border: "1px solid var(--border-subtle)",
              }}
              title="Source Data Verification SHA-256 digest of active manuscript"
            >
              <ShieldCheck className="h-3 w-3" /> SDV {docSdvHash}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label
              className="ui-control flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs"
              title="Hide other coders' spans for blinded inter-rater coding"
            >
              <EyeOff className="h-3.5 w-3.5" style={{ color: blindedMode ? "var(--warning)" : "var(--fg-muted)" }} />
              <input
                type="checkbox"
                checked={blindedMode}
                onChange={(e) => setBlindedMode(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Blinded Dual-Coding</span>
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncActiveDoc()}
              className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Sync Spans
            </button>

            <button
              type="button"
              onClick={() => setShowQualModal(false)}
              aria-label="Close"
              className="ui-hover rounded p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 5 Tabs */}
        <div
          className="no-scrollbar flex items-center gap-1 overflow-x-auto px-4 py-2 text-xs"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "codebook" as const, label: `Codebook & Coding (${codes.length})`, icon: Tag },
              { id: "matrix" as const, label: `Evidence Matrix (${visibleSegments.length})`, icon: FileSpreadsheet },
              { id: "biostats" as const, label: "Biostatistics & IRR", icon: Activity },
              { id: "graph" as const, label: "Graph & Cytoscape", icon: Network },
              { id: "audit" as const, label: `ALCOA+ Audit (${auditEntries.length})`, icon: ShieldCheck },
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

        {statusMsg && (
          <div
            className="flex items-center justify-between px-4 py-1.5 text-xs"
            style={{
              backgroundColor: "var(--bg-window)",
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            <span>{statusMsg}</span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-[10px] underline"
              style={{ color: "var(--fg-muted)" }}
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
          {/* TAB 1: CODEBOOK & CODING */}
          {tab === "codebook" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <form
                onSubmit={(e) => void handleCreateCode(e)}
                className="space-y-3 rounded-xl p-3.5 lg:col-span-4"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="font-semibold">Add Hierarchical Code</div>
                <label className="block space-y-1">
                  <span style={{ color: "var(--fg-muted)" }}>Code Label</span>
                  <input
                    type="text"
                    required
                    value={newCodeLabel}
                    onChange={(e) => setNewCodeLabel(e.target.value)}
                    placeholder="e.g. Treatment Adherence"
                    className="ui-control w-full rounded px-2.5 py-1.5 text-xs"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span style={{ color: "var(--fg-muted)" }}>Code ID (optional)</span>
                    <input
                      type="text"
                      value={newCodeId}
                      onChange={(e) => setNewCodeId(e.target.value)}
                      placeholder="ADHERENCE"
                      className="ui-control w-full rounded px-2 py-1 font-mono text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--fg-muted)" }}>Domain</span>
                    <input
                      type="text"
                      value={newCodeDomain}
                      onChange={(e) => setNewCodeDomain(e.target.value)}
                      placeholder="clinical"
                      className="ui-control w-full rounded px-2 py-1 text-xs"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span style={{ color: "var(--fg-muted)" }}>Parent Code (optional)</span>
                  <select
                    value={newCodeParent}
                    onChange={(e) => setNewCodeParent(e.target.value)}
                    className="ui-control w-full rounded px-2 py-1 text-xs"
                  >
                    <option value="">None (Root Code)</option>
                    {codes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.id})
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-1.5">
                  {DEFAULT_CODE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewCodeColor(hex)}
                      className="h-5 w-5 rounded-full"
                      style={{
                        backgroundColor: hex,
                        boxShadow:
                          newCodeColor === hex
                            ? `0 0 0 2px var(--bg-window), 0 0 0 3.5px ${hex}`
                            : "none",
                      }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1 rounded-md py-1.5 font-semibold"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Code to Codebook
                </button>
              </form>

              <div className="space-y-2 lg:col-span-8">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Active Codebook ({codes.length} codes) — Select text in editor &amp; click Wrap
                  </span>
                </div>
                {codes.length === 0 ? (
                  <div
                    className="rounded-xl p-6 text-center"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                      color: "var(--fg-muted)",
                    }}
                  >
                    No qualitative codes defined yet. Add your first code on the left to start
                    wrapping <code>&#123;.qual&#125;</code> spans.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {codes.map((code) => {
                      const count = visibleSegments.filter((s) => s.codeId === code.id).length;
                      return (
                        <div
                          key={code.id}
                          className="flex items-center justify-between gap-2 rounded-lg p-2.5"
                          style={{
                            backgroundColor: "var(--bg-window)",
                            border: "1px solid var(--border-subtle)",
                            marginLeft: code.parentId ? "18px" : "0px",
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: code.color }}
                            />
                            <div className="min-w-0">
                              <div className="truncate font-semibold">
                                {code.label}{" "}
                                <span
                                  className="font-mono text-[10px]"
                                  style={{ color: "var(--fg-muted)" }}
                                >
                                  ({code.id})
                                </span>
                              </div>
                              <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
                                Domain: {code.domain ?? "general"} · {count} coded span(s)
                                {code.parentId ? ` · Child of ${code.parentId}` : ""}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleWrapSelectionWithCode(code)}
                              className="rounded px-2.5 py-1 text-[11px] font-semibold"
                              style={{
                                backgroundColor: code.color,
                                color: "#ffffff",
                              }}
                            >
                              Wrap Selection &#123;.qual&#125;
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCode(code.id)}
                              title="Delete code"
                              className="ui-hover rounded p-1"
                              style={{ color: "var(--danger)" }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: EVIDENCE MATRIX */}
          {tab === "matrix" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={matrixFilterCode}
                    onChange={(e) => setMatrixFilterCode(e.target.value)}
                    className="ui-control rounded px-2 py-1 text-xs"
                  >
                    <option value="">All Codes ({segments.length})</option>
                    {codes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.id})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={matrixSearch}
                    onChange={(e) => setMatrixSearch(e.target.value)}
                    placeholder="Filter excerpts, coders, or files..."
                    className="ui-control rounded px-2.5 py-1 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        "evidence_matrix.csv",
                        exportEvidenceMatrix(visibleSegments, "csv"),
                        "text/csv;charset=utf-8"
                      )
                    }
                    className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        "evidence_matrix.tsv",
                        exportEvidenceMatrix(visibleSegments, "tsv"),
                        "text/tab-separated-values;charset=utf-8"
                      )
                    }
                    className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                  >
                    <Download className="h-3 w-3" /> TSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        "evidence_matrix.qmd",
                        exportEvidenceMatrix(visibleSegments, "qmd"),
                        "text/markdown;charset=utf-8"
                      )
                    }
                    className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                  >
                    <Download className="h-3 w-3" /> Quarto (.qmd)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      insertIntoEditor(`\n${exportEvidenceMatrix(visibleSegments, "qmd")}\n`);
                      appendConsole("info", "Inserted Qualitative Evidence Matrix into document.");
                    }}
                    className="flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                  >
                    <Plus className="h-3 w-3" /> Insert Table
                  </button>
                </div>
              </div>

              <div
                className="overflow-auto rounded-lg"
                style={{ border: "1px solid var(--border-subtle)" }}
              >
                <table className="w-full text-left text-[11px]">
                  <thead style={{ backgroundColor: "var(--bg-sidebar)" }}>
                    <tr>
                      <th className="px-2.5 py-1.5">Code</th>
                      <th className="px-2.5 py-1.5">Excerpt</th>
                      <th className="px-2.5 py-1.5">Document / Line</th>
                      <th className="px-2.5 py-1.5">Coder</th>
                      <th className="px-2.5 py-1.5">SDV SHA-256</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSegments.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-8 text-center"
                          style={{ color: "var(--fg-muted)" }}
                        >
                          No coded spans indexed. Wrap selections with <code>&#123;.qual&#125;</code> and
                          click Sync Spans.
                        </td>
                      </tr>
                    ) : (
                      visibleSegments.map((seg) => {
                        const codeColor =
                          codes.find((c) => c.id === seg.codeId)?.color ?? "#3584e4";
                        return (
                          <tr
                            key={seg.id}
                            className="ui-hover"
                            style={{ borderTop: "1px solid var(--border-subtle)" }}
                          >
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
                                style={{ backgroundColor: codeColor }}
                              >
                                {seg.codeId}
                              </span>
                            </td>
                            <td className="max-w-md px-2.5 py-1.5">{seg.excerpt}</td>
                            <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  jumpToEditorLine(seg.lineStart);
                                  setShowQualModal(false);
                                }}
                                className="underline"
                                style={{ color: "var(--accent)" }}
                              >
                                {seg.docPath || "active"}:L{seg.lineStart}
                              </button>
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">{seg.coderId}</td>
                            <td className="px-2.5 py-1.5 font-mono text-[10px]" style={{ color: "var(--success)" }}>
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3" /> {seg.sdvHash.slice(0, 10)}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: BIOSTATISTICS & IRR */}
          {tab === "biostats" && (
            <div className="space-y-4">
              {/* IRR KPI Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  effectiveBiostats.cohensKappa,
                  effectiveBiostats.fleissKappa,
                  effectiveBiostats.krippendorffAlpha,
                ].map((k) => (
                  <div
                    key={k.metricName}
                    className="rounded-xl p-3.5"
                    style={{
                      backgroundColor: "var(--bg-window)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="text-[11px] font-semibold" style={{ color: "var(--fg-muted)" }}>
                      {k.metricName}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-bold" style={{ color: "var(--accent)" }}>
                      {Number.isFinite(k.statistic) ? k.statistic.toFixed(3) : "—"}
                    </div>
                    <div className="mt-1 text-[11px]">
                      {k.interpretation} · 95% CI [{k.ciLower.toFixed(2)}, {k.ciUpper.toFixed(2)}]
                    </div>
                    <div className="text-[10px]" style={{ color: "var(--fg-muted)" }}>
                      Po = {(k.observedAgreement * 100).toFixed(1)}% · Units = {k.nUnits} · Raters ={" "}
                      {k.nRaters}
                    </div>
                  </div>
                ))}
              </div>

              {/* Thematic Saturation SVG Chart */}
              <div
                className="rounded-xl p-3.5"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="mb-2 flex items-center justify-between font-semibold">
                  <span>Thematic Saturation Curve (Cumulative Unique Codes vs. Documents)</span>
                  <span className="font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>
                    {effectiveBiostats.uniqueCodes} unique codes across{" "}
                    {effectiveBiostats.uniqueDocuments} doc(s)
                  </span>
                </div>
                {effectiveBiostats.saturationCurve.length === 0 ? (
                  <div className="py-6 text-center" style={{ color: "var(--fg-muted)" }}>
                    Sync coded spans from one or more documents to plot thematic saturation.
                  </div>
                ) : (
                  <svg viewBox="0 0 560 150" className="h-36 w-full">
                    {(() => {
                      const pts = effectiveBiostats.saturationCurve;
                      const maxY = Math.max(
                        1,
                        ...pts.map((p) => p.cumulativeUniqueCodes)
                      );
                      const poly = pts
                        .map((p, idx) => {
                          const x =
                            40 + (pts.length === 1 ? 240 : (idx / (pts.length - 1)) * 490);
                          const y = 125 - (p.cumulativeUniqueCodes / maxY) * 100;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(" ");
                      return (
                        <>
                          <line x1={40} y1={125} x2={535} y2={125} stroke="var(--border-subtle)" />
                          <line x1={40} y1={20} x2={40} y2={125} stroke="var(--border-subtle)" />
                          <polyline
                            fill="none"
                            stroke="var(--accent)"
                            strokeWidth="2.4"
                            points={poly}
                          />
                          {pts.map((p, idx) => {
                            const x =
                              40 + (pts.length === 1 ? 240 : (idx / (pts.length - 1)) * 490);
                            const y = 125 - (p.cumulativeUniqueCodes / maxY) * 100;
                            return (
                              <g key={p.docIndex}>
                                <circle cx={x} cy={y} r={4} fill="var(--accent)" />
                                <text
                                  x={x}
                                  y={y - 8}
                                  textAnchor="middle"
                                  fontSize="9"
                                  fill="var(--fg-primary)"
                                >
                                  {p.cumulativeUniqueCodes} (+{p.newCodesAdded})
                                </text>
                                <text
                                  x={x}
                                  y={140}
                                  textAnchor="middle"
                                  fontSize="8.5"
                                  fill="var(--fg-muted)"
                                >
                                  D{p.docIndex}
                                </text>
                              </g>
                            );
                          })}
                        </>
                      );
                    })()}
                  </svg>
                )}
              </div>

              {/* Fisher's Exact Co-occurrence Enrichment Table */}
              <div
                className="overflow-auto rounded-xl"
                style={{ border: "1px solid var(--border-subtle)" }}
              >
                <div
                  className="px-3 py-2 font-semibold"
                  style={{
                    backgroundColor: "var(--bg-sidebar)",
                    borderBottom: "1px solid var(--border-subtle)",
                  }}
                >
                  Fisher&apos;s Exact Code Co-Occurrence Enrichment (BH-FDR Adjusted)
                </div>
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <th className="px-3 py-1.5">Code Pair</th>
                      <th className="px-3 py-1.5">2×2 (a/b/c/d)</th>
                      <th className="px-3 py-1.5">Odds Ratio</th>
                      <th className="px-3 py-1.5">Fisher p</th>
                      <th className="px-3 py-1.5">BH q-value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {effectiveBiostats.enrichments.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-5 text-center"
                          style={{ color: "var(--fg-muted)" }}
                        >
                          Need at least 2 co-occurring codes to compute Fisher&apos;s exact enrichment.
                        </td>
                      </tr>
                    ) : (
                      effectiveBiostats.enrichments.slice(0, 20).map((en, i) => (
                        <tr
                          key={i}
                          style={{ borderTop: "1px solid var(--border-subtle)" }}
                        >
                          <td className="px-3 py-1.5 font-mono font-semibold">
                            {en.codeA} ↔ {en.codeB}
                          </td>
                          <td className="px-3 py-1.5 font-mono">
                            {en.a}/{en.b}/{en.c}/{en.d}
                          </td>
                          <td className="px-3 py-1.5 font-mono">
                            {Number.isFinite(en.oddsRatio) ? en.oddsRatio.toFixed(2) : "∞"}
                          </td>
                          <td className="px-3 py-1.5 font-mono">
                            {en.pValueTwoSided.toExponential(2)}
                          </td>
                          <td className="px-3 py-1.5 font-mono">
                            {en.qValueBh !== undefined ? en.qValueBh.toExponential(2) : "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: GRAPH & CYTOSCAPE */}
          {tab === "graph" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomGraph(null);
                      setGraphMode("cooccurrence");
                    }}
                    className="rounded px-2.5 py-1 font-medium"
                    style={{
                      backgroundColor:
                        !customGraph && graphMode === "cooccurrence"
                          ? "var(--accent)"
                          : "var(--bg-window)",
                      color:
                        !customGraph && graphMode === "cooccurrence"
                          ? "var(--accent-fg)"
                          : "var(--fg-primary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    Code Co-Occurrence
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomGraph(null);
                      setGraphMode("bipartite");
                    }}
                    className="rounded px-2.5 py-1 font-medium"
                    style={{
                      backgroundColor:
                        !customGraph && graphMode === "bipartite"
                          ? "var(--accent)"
                          : "var(--bg-window)",
                      color:
                        !customGraph && graphMode === "bipartite"
                          ? "var(--accent-fg)"
                          : "var(--fg-primary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    Bipartite (Codes ↔ Docs)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGraphZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                    className="ui-control rounded px-2 py-1"
                  >
                    −
                  </button>
                  <span className="font-mono text-[11px]">{Math.round(graphZoom * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setGraphZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))}
                    className="ui-control rounded px-2 py-1"
                  >
                    +
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={importFileRef}
                    type="file"
                    accept=".cx2,.json,.graphml,.xml"
                    onChange={(e) => void handleImportNetworkFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importFileRef.current?.click()}
                    className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-[11px]"
                  >
                    <Upload className="h-3 w-3" /> Import CX2 / GraphML
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        "qual_network.cx2",
                        serializeToCx2(activeGraph, activeGraph.name),
                        "application/json;charset=utf-8"
                      )
                    }
                    className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-[11px]"
                  >
                    <Download className="h-3 w-3" /> Export CX2
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        "qual_network.graphml",
                        serializeToGraphML(activeGraph),
                        "application/xml;charset=utf-8"
                      )
                    }
                    className="ui-control flex items-center gap-1 rounded px-2.5 py-1 text-[11px]"
                  >
                    <Download className="h-3 w-3" /> Export GraphML
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePushCyRest()}
                    className="flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                  >
                    <Send className="h-3 w-3" /> Push to Local CyREST
                  </button>
                </div>
              </div>

              {cyrestStatus && (
                <div className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  {cyrestStatus}
                </div>
              )}

              <div
                className="overflow-hidden rounded-xl"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <svg
                  ref={svgRef}
                  viewBox="0 0 640 360"
                  className="h-[360px] w-full select-none"
                  onPointerMove={(e) => {
                    if (!dragNodeId || !svgRef.current) return;
                    const rect = svgRef.current.getBoundingClientRect();
                    const x = ((e.clientX - rect.left) / rect.width) * 640;
                    const y = ((e.clientY - rect.top) / rect.height) * 360;
                    setNodeOverrides((prev) => ({
                      ...prev,
                      [dragNodeId]: {
                        x: Math.max(30, Math.min(610, x)),
                        y: Math.max(30, Math.min(330, y)),
                      },
                    }));
                  }}
                  onPointerUp={() => setDragNodeId(null)}
                  onPointerLeave={() => setDragNodeId(null)}
                >
                  <g
                    transform={`translate(${320 * (1 - graphZoom)}, ${180 * (1 - graphZoom)}) scale(${graphZoom})`}
                  >
                    {activeGraph.edges.map((edge) => {
                      const p1 = graphCoords[edge.sourceId];
                      const p2 = graphCoords[edge.targetId];
                      if (!p1 || !p2) return null;
                      return (
                        <line
                          key={edge.id}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke="var(--fg-muted)"
                          strokeOpacity={0.55}
                          strokeWidth={Math.min(5, 1 + edge.weight * 0.6)}
                        />
                      );
                    })}
                    {activeGraph.nodes.map((node) => {
                      const pt = graphCoords[node.id] ?? { x: 320, y: 180 };
                      const r = Math.min(26, 12 + node.groundedness * 2);
                      const isHovered = hoveredNodeId === node.id;
                      return (
                        <g
                          key={node.id}
                          transform={`translate(${pt.x}, ${pt.y})`}
                          style={{ cursor: "grab" }}
                          onMouseEnter={() => setHoveredNodeId(node.id)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDragNodeId(node.id);
                          }}
                        >
                          <circle
                            r={r}
                            fill={node.colorHex || "#3584e4"}
                            stroke={isHovered ? "var(--fg-primary)" : "#ffffff"}
                            strokeWidth={isHovered ? 2.5 : 1.5}
                          />
                          <text
                            y={r + 12}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="600"
                            fill="var(--fg-primary)"
                          >
                            {node.label.slice(0, 18)}
                          </text>
                          <title>
                            {`${node.label} (${node.nodeType}) · Groundedness: ${node.groundedness} · Density: ${node.density}`}
                          </title>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>
              <div className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                {activeGraph.nodes.length} nodes · {activeGraph.edges.length} edges · Drag any node
                to reposition; export lossless CX2 / GraphML for Cytoscape Desktop.
              </div>
            </div>
          )}

          {/* TAB 5: ALCOA+ AUDIT LOG */}
          {tab === "audit" && (
            <div
              className="overflow-auto rounded-xl"
              style={{ border: "1px solid var(--border-subtle)" }}
            >
              <table className="w-full text-left text-[11px]">
                <thead style={{ backgroundColor: "var(--bg-sidebar)" }}>
                  <tr>
                    <th className="px-3 py-1.5">Timestamp (UTC)</th>
                    <th className="px-3 py-1.5">User</th>
                    <th className="px-3 py-1.5">Action</th>
                    <th className="px-3 py-1.5">Target</th>
                    <th className="px-3 py-1.5">Rationale / SDV</th>
                  </tr>
                </thead>
                <tbody>
                  {auditEntries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center"
                        style={{ color: "var(--fg-muted)" }}
                      >
                        No ALCOA+ audit entries yet. Creating codes or syncing spans records
                        immutable timestamped provenance.
                      </td>
                    </tr>
                  ) : (
                    auditEntries.map((entry) => (
                      <tr
                        key={entry.id}
                        style={{ borderTop: "1px solid var(--border-subtle)" }}
                      >
                        <td className="px-3 py-1.5 font-mono whitespace-nowrap">
                          {entry.timestampUtc}
                        </td>
                        <td className="px-3 py-1.5">{entry.userId}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold">{entry.action}</td>
                        <td className="px-3 py-1.5 font-mono">
                          {entry.targetTable}:{entry.targetId}
                        </td>
                        <td className="px-3 py-1.5" style={{ color: "var(--fg-muted)" }}>
                          {entry.rationale ?? "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
