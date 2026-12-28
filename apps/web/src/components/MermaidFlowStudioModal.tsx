// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useRef, useState } from "react";
import { GitBranch, Plus, Trash2, Wand2, X } from "lucide-react";
import {
  MERMAID_TEMPLATES,
  parseMermaidGraph,
  serializeMermaidGraph,
  type MermaidDiagramKind,
  type MermaidDirection,
  type MermaidEdgeStyle,
  type MermaidGraph,
  type MermaidNode,
  type MermaidNodeShape,
  type MermaidPalette,
} from "@imladris/shared";
import { useWorkspaceStore } from "../state/workspaceStore";

const PALETTE_COLORS: Record<MermaidPalette, { fill: string; stroke: string; text: string }> = {
  default: { fill: "var(--bg-surface)", stroke: "var(--border-subtle)", text: "var(--fg-primary)" },
  blue: { fill: "#dbeafe", stroke: "#2563eb", text: "#1e3a8a" },
  green: { fill: "#dcfce7", stroke: "#16a34a", text: "#14532d" },
  amber: { fill: "#fef3c7", stroke: "#d97706", text: "#78350f" },
  red: { fill: "#fee2e2", stroke: "#dc2626", text: "#7f1d1d" },
  purple: { fill: "#f3e8ff", stroke: "#9333ea", text: "#581c87" },
  teal: { fill: "#ccfbf1", stroke: "#0d9488", text: "#134e4a" },
};

let mermaidNodeSeq = 0;

function layoutNodes(graph: MermaidGraph): Record<string, { x: number; y: number }> {
  const pos: Record<string, { x: number; y: number }> = {};
  const isHorizontal = graph.direction === "LR" || graph.direction === "RL";
  const cols = isHorizontal ? Math.max(1, graph.nodes.length) : Math.min(3, Math.max(1, Math.ceil(Math.sqrt(graph.nodes.length))));
  graph.nodes.forEach((n, idx) => {
    if (typeof n.x === "number" && typeof n.y === "number") {
      pos[n.id] = { x: n.x, y: n.y };
    } else if (isHorizontal) {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      pos[n.id] = { x: 85 + col * 155, y: 75 + row * 100 };
    } else {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      pos[n.id] = { x: 100 + col * 180, y: 55 + row * 95 };
    }
  });
  return pos;
}

export function MermaidFlowStudioModal() {
  const {
    showMermaidModal,
    setShowMermaidModal,
    insertIntoEditor,
    appendConsole,
  } = useWorkspaceStore();

  const initialSource =
    MERMAID_TEMPLATES[0]?.source ??
    "flowchart TD\n  A[Start] --> B[Analysis]\n  B --> C[Manuscript]";

  const [source, setSource] = useState(initialSource);
  const [graph, setGraph] = useState<MermaidGraph>(() => parseMermaidGraph(initialSource));
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [newNodeLabel, setNewNodeLabel] = useState("");
  const [newEdgeFrom, setNewEdgeFrom] = useState("");
  const [newEdgeTo, setNewEdgeTo] = useState("");
  const [newEdgeLabel, setNewEdgeLabel] = useState("");
  const [newEdgeStyle, setNewEdgeStyle] = useState<MermaidEdgeStyle>("solid_arrow");
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!showMermaidModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowMermaidModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showMermaidModal, setShowMermaidModal]);

  const positions = useMemo(() => layoutNodes(graph), [graph]);

  if (!showMermaidModal) return null;

  function applyGraphUpdate(next: MermaidGraph) {
    setGraph(next);
    setSource(serializeMermaidGraph(next));
  }

  function handleSourceChange(nextSrc: string) {
    setSource(nextSrc);
    try {
      const parsed = parseMermaidGraph(nextSrc);
      // Preserve dragged coordinates for nodes with matching IDs
      const prevCoords = new Map(
        graph.nodes
          .filter((n) => typeof n.x === "number" && typeof n.y === "number")
          .map((n) => [n.id, { x: n.x!, y: n.y! }])
      );
      parsed.nodes = parsed.nodes.map((n) => {
        const c = prevCoords.get(n.id);
        return c ? { ...n, x: c.x, y: c.y } : n;
      });
      setGraph(parsed);
    } catch {
      // Allow intermediate edits while typing Mermaid syntax
    }
  }

  function handleAddNode() {
    const label = newNodeLabel.trim() || `Step ${graph.nodes.length + 1}`;
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const ts = Date.now().toString(36).slice(-4).toUpperCase();
    const seq = (++mermaidNodeSeq).toString(36).toUpperCase();
    const id = `N${ts}${seq}${rand}`;
    const nextNode: MermaidNode = {
      id,
      label,
      shape: "rounded",
      palette: "blue",
      x: 110 + (graph.nodes.length % 3) * 170,
      y: 65 + Math.floor(graph.nodes.length / 3) * 90,
    };
    applyGraphUpdate({ ...graph, nodes: [...graph.nodes, nextNode] });
    setSelectedNodeId(id);
    setNewNodeLabel("");
  }

  function handleUpdateNode(id: string, patch: Partial<MermaidNode>) {
    applyGraphUpdate({
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    });
  }

  function handleDeleteNode(id: string) {
    applyGraphUpdate({
      ...graph,
      nodes: graph.nodes.filter((n) => n.id !== id),
      edges: graph.edges.filter((e) => e.from !== id && e.to !== id),
    });
    if (selectedNodeId === id) setSelectedNodeId(null);
  }

  function handleAddEdge() {
    const from = newEdgeFrom || graph.nodes[0]?.id;
    const to = newEdgeTo || graph.nodes[1]?.id;
    if (!from || !to || from === to) return;
    applyGraphUpdate({
      ...graph,
      edges: [
        ...graph.edges,
        {
          id: `E${Date.now().toString(36)}`,
          from,
          to,
          label: newEdgeLabel.trim() || undefined,
          style: newEdgeStyle,
        },
      ],
    });
    setNewEdgeLabel("");
  }

  function handleDeleteEdge(edgeId: string) {
    applyGraphUpdate({
      ...graph,
      edges: graph.edges.filter((e) => e.id !== edgeId),
    });
  }

  function handleSvgPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragNodeId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 640;
    const y = ((e.clientY - rect.top) / rect.height) * 360;
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === dragNodeId
          ? { ...n, x: Math.max(55, Math.min(585, x)), y: Math.max(30, Math.min(330, y)) }
          : n
      ),
    }));
  }

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setShowMermaidModal(false)}
    >
      <div
        className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
          style={{
            backgroundColor: "var(--bg-header)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <GitBranch className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>Visual Flow &amp; Mermaid Studio (Ctrl+Shift+D)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Diagram Kind"
              value={graph.kind}
              onChange={(e) =>
                applyGraphUpdate({
                  ...graph,
                  kind: e.target.value as MermaidDiagramKind,
                })
              }
              className="ui-control rounded px-2 py-1 text-xs"
            >
              <option value="flowchart">Flowchart</option>
              <option value="mindmap">Mindmap</option>
              <option value="sequence">Sequence</option>
              <option value="state">State Diagram</option>
            </select>

            <select
              aria-label="Direction"
              value={graph.direction}
              onChange={(e) =>
                applyGraphUpdate({
                  ...graph,
                  direction: e.target.value as MermaidDirection,
                })
              }
              className="ui-control rounded px-2 py-1 text-xs"
            >
              <option value="TD">Top → Down (TD)</option>
              <option value="LR">Left → Right (LR)</option>
              <option value="BT">Bottom → Top (BT)</option>
              <option value="RL">Right → Left (RL)</option>
            </select>

            <select
              aria-label="Template Picker"
              defaultValue=""
              onChange={(e) => {
                const tpl = MERMAID_TEMPLATES.find((t) => t.id === e.target.value);
                if (tpl) {
                  setSource(tpl.source);
                  setGraph(parseMermaidGraph(tpl.source));
                  setSelectedNodeId(null);
                }
              }}
              className="ui-control rounded px-2 py-1 text-xs"
            >
              <option value="" disabled>
                Load Template...
              </option>
              {MERMAID_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                setGraph((prev) => ({
                  ...prev,
                  nodes: prev.nodes.map((n) => ({ ...n, x: undefined, y: undefined })),
                }))
              }
              className="ui-control flex items-center gap-1 rounded px-2 py-1 text-xs"
              title="Auto-Layout Nodes"
            >
              <Wand2 className="h-3.5 w-3.5" /> Auto-Layout
            </button>

            <button
              type="button"
              onClick={() => setShowMermaidModal(false)}
              aria-label="Close"
              className="ui-hover rounded p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Workspace Split */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* Left: Visual Interactive SVG Canvas + Source Editor */}
          <div className="flex min-h-0 flex-col lg:col-span-8" style={{ borderRight: "1px solid var(--border-subtle)" }}>
            <div className="relative flex-1 overflow-hidden p-3" style={{ backgroundColor: "var(--bg-window)" }}>
              <svg
                ref={svgRef}
                viewBox="0 0 640 360"
                className="h-full w-full select-none rounded-lg"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-subtle)",
                }}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={() => setDragNodeId(null)}
                onPointerLeave={() => setDragNodeId(null)}
              >
                <defs>
                  <marker
                    id="mermaid-arrow"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fg-muted)" />
                  </marker>
                </defs>

                {/* Edges */}
                {graph.edges.map((edge) => {
                  const p1 = positions[edge.from];
                  const p2 = positions[edge.to];
                  if (!p1 || !p2) return null;
                  const midX = (p1.x + p2.x) / 2;
                  const midY = (p1.y + p2.y) / 2;
                  return (
                    <g key={edge.id}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke="var(--fg-muted)"
                        strokeWidth={edge.style === "thick_arrow" ? 2.6 : 1.5}
                        strokeDasharray={edge.style === "dotted_arrow" ? "5 4" : undefined}
                        markerEnd={edge.style !== "solid_line" ? "url(#mermaid-arrow)" : undefined}
                        markerStart={edge.style === "bidirectional" ? "url(#mermaid-arrow)" : undefined}
                      />
                      {edge.label && (
                        <g>
                          <rect
                            x={midX - 30}
                            y={midY - 9}
                            width={60}
                            height={16}
                            rx={4}
                            fill="var(--bg-surface)"
                            stroke="var(--border-subtle)"
                          />
                          <text
                            x={midX}
                            y={midY + 2}
                            textAnchor="middle"
                            fontSize="9"
                            fill="var(--fg-primary)"
                          >
                            {edge.label.slice(0, 14)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Nodes */}
                {graph.nodes.map((node) => {
                  const pt = positions[node.id] ?? { x: 120, y: 80 };
                  const colors = PALETTE_COLORS[node.palette ?? "default"] ?? PALETTE_COLORS.default;
                  const isSel = node.id === selectedNodeId;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pt.x}, ${pt.y})`}
                      style={{ cursor: "grab" }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(node.id);
                        setDragNodeId(node.id);
                      }}
                    >
                      {node.shape === "diamond" ? (
                        <polygon
                          points="0,-24 64,0 0,24 -64,0"
                          fill={colors.fill}
                          stroke={isSel ? "var(--accent)" : colors.stroke}
                          strokeWidth={isSel ? 2.5 : 1.5}
                        />
                      ) : (
                        <rect
                          x={-62}
                          y={-20}
                          width={124}
                          height={40}
                          rx={
                            node.shape === "stadium" || node.shape === "circle"
                              ? 20
                              : node.shape === "rounded"
                                ? 8
                                : 3
                          }
                          fill={colors.fill}
                          stroke={isSel ? "var(--accent)" : colors.stroke}
                          strokeWidth={isSel ? 2.5 : 1.5}
                        />
                      )}
                      <text
                        x={0}
                        y={3}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill={colors.text}
                      >
                        {node.label.slice(0, 20)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <span
                className="pointer-events-none absolute bottom-5 left-5 rounded px-2 py-0.5 text-[10px]"
                style={{
                  backgroundColor: "var(--bg-header)",
                  color: "var(--fg-muted)",
                }}
              >
                Drag nodes to arrange · Click a node to edit properties
              </span>
            </div>

            {/* Synchronized Mermaid Source */}
            <div
              className="flex h-44 shrink-0 flex-col p-3"
              style={{ borderTop: "1px solid var(--border-subtle)" }}
            >
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                <span>Synchronized Mermaid Source</span>
                <span style={{ color: "var(--fg-muted)" }}>
                  {graph.nodes.length} nodes · {graph.edges.length} edges
                </span>
              </div>
              <textarea
                value={source}
                onChange={(e) => handleSourceChange(e.target.value)}
                className="ui-control min-h-0 flex-1 resize-none rounded-lg p-2 font-mono text-[11px] outline-none"
              />
            </div>
          </div>

          {/* Right: Node & Edge Inspector */}
          <div className="flex min-h-0 flex-col space-y-4 overflow-y-auto p-3.5 text-xs lg:col-span-4">
            {/* Add Node */}
            <div
              className="space-y-2 rounded-lg p-3"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="font-semibold">Add Node</div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newNodeLabel}
                  onChange={(e) => setNewNodeLabel(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddNode()}
                  placeholder="Node label (e.g. QC Check)"
                  className="ui-control flex-1 rounded px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddNode}
                  className="flex items-center gap-1 rounded px-2.5 py-1 font-semibold"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>

            {/* Selected Node Editor */}
            {selectedNode && (
              <div
                className="space-y-2 rounded-lg p-3"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--accent)",
                }}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Edit Node: {selectedNode.id}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(selectedNode.id)}
                    className="rounded p-1 hover:bg-black/10"
                    style={{ color: "var(--danger)" }}
                    title="Delete node"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) => handleUpdateNode(selectedNode.id, { label: e.target.value })}
                  className="ui-control w-full rounded px-2 py-1 text-xs"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={selectedNode.shape}
                    onChange={(e) =>
                      handleUpdateNode(selectedNode.id, {
                        shape: e.target.value as MermaidNodeShape,
                      })
                    }
                    className="ui-control rounded px-2 py-1 text-xs"
                  >
                    <option value="rectangle">Rectangle</option>
                    <option value="rounded">Rounded</option>
                    <option value="stadium">Stadium</option>
                    <option value="diamond">Diamond</option>
                    <option value="database">Database</option>
                    <option value="hexagon">Hexagon</option>
                    <option value="circle">Circle</option>
                  </select>
                  <select
                    value={selectedNode.palette ?? "default"}
                    onChange={(e) =>
                      handleUpdateNode(selectedNode.id, {
                        palette: e.target.value as MermaidPalette,
                      })
                    }
                    className="ui-control rounded px-2 py-1 text-xs"
                  >
                    <option value="default">Default</option>
                    <option value="blue">Blue</option>
                    <option value="green">Green</option>
                    <option value="amber">Amber</option>
                    <option value="red">Red</option>
                    <option value="purple">Purple</option>
                    <option value="teal">Teal</option>
                  </select>
                </div>
              </div>
            )}

            {/* Add Edge */}
            <div
              className="space-y-2 rounded-lg p-3"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="font-semibold">Connect Nodes (Edge)</div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={newEdgeFrom}
                  onChange={(e) => setNewEdgeFrom(e.target.value)}
                  className="ui-control rounded px-2 py-1 text-xs"
                >
                  <option value="">From...</option>
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.id}: {n.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newEdgeTo}
                  onChange={(e) => setNewEdgeTo(e.target.value)}
                  className="ui-control rounded px-2 py-1 text-xs"
                >
                  <option value="">To...</option>
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.id}: {n.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newEdgeLabel}
                  onChange={(e) => setNewEdgeLabel(e.target.value)}
                  placeholder="Edge label (optional)"
                  className="ui-control flex-1 rounded px-2 py-1 text-xs"
                />
                <select
                  value={newEdgeStyle}
                  onChange={(e) => setNewEdgeStyle(e.target.value as MermaidEdgeStyle)}
                  className="ui-control rounded px-1.5 py-1 text-xs"
                >
                  <option value="solid_arrow">--&gt;</option>
                  <option value="dotted_arrow">-.&gt;</option>
                  <option value="thick_arrow">==&gt;</option>
                  <option value="bidirectional">&lt;--&gt;</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddEdge}
                className="ui-control w-full rounded py-1 font-medium"
              >
                + Add Edge
              </button>

              {graph.edges.length > 0 && (
                <div className="max-h-32 space-y-1 overflow-y-auto pt-1">
                  {graph.edges.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between rounded px-2 py-1 font-mono text-[10px]"
                      style={{ backgroundColor: "var(--bg-surface)" }}
                    >
                      <span className="truncate">
                        {e.from} → {e.to} {e.label ? `(${e.label})` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteEdge(e.id)}
                        className="opacity-70 hover:opacity-100"
                        style={{ color: "var(--danger)" }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 px-4 py-2.5"
          style={{
            backgroundColor: "var(--bg-header)",
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              insertIntoEditor(`\n\`\`\`{mermaid}\n${source.trim()}\n\`\`\`\n`);
              appendConsole("info", "Inserted {mermaid} diagram chunk into document.");
              setShowMermaidModal(false);
            }}
            className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            <Plus className="h-3.5 w-3.5" /> Insert &#123;mermaid&#125; Chunk into Document
          </button>
        </div>
      </div>
    </div>
  );
}
