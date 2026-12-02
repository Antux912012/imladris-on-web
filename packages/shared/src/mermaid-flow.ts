// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export type MermaidDiagramKind = "flowchart" | "mindmap" | "sequence" | "state";
export type MermaidDirection = "TD" | "LR" | "BT" | "RL";
export type MermaidNodeShape =
  | "rectangle"
  | "rounded"
  | "stadium"
  | "diamond"
  | "database"
  | "subroutine"
  | "hexagon"
  | "circle"
  | "parallelogram"
  | "cloud";
export type MermaidEdgeStyle =
  | "solid_arrow"
  | "dotted_arrow"
  | "thick_arrow"
  | "solid_line"
  | "bidirectional";
export type MermaidPalette =
  | "default"
  | "blue"
  | "green"
  | "amber"
  | "red"
  | "purple"
  | "teal";

export interface MermaidNode {
  id: string;
  label: string;
  shape: MermaidNodeShape;
  palette?: MermaidPalette;
  parentId?: string;
  subgraph?: string;
  x?: number;
  y?: number;
}

export interface MermaidEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  style: MermaidEdgeStyle;
}

export interface MermaidGraph {
  kind: MermaidDiagramKind;
  direction: MermaidDirection;
  nodes: MermaidNode[];
  edges: MermaidEdge[];
}

export interface MermaidTemplate {
  id: string;
  title: string;
  description: string;
  kind: MermaidDiagramKind;
  direction: MermaidDirection;
  source: string;
}

export const MERMAID_TEMPLATES: readonly MermaidTemplate[] = [
  {
    id: "rna-seq",
    title: "Bioinformatics RNA-Seq Pipeline",
    description:
      "FASTQ quality control, HISAT2 alignment, featureCounts, and DESeq2 differential expression",
    kind: "flowchart",
    direction: "TD",
    source: `flowchart TD
  FASTQ[/"Raw FASTQ Reads"/] --> QC{"FastQC Pass?"}
  QC -->|"Yes"| Align["HISAT2 Alignment"]
  QC -.->|"Adapter Trim"| Trim["fastp Trimming"]
  Trim --> Align
  Align --> BAM[("Sorted BAM Files")]
  BAM --> Counts["featureCounts Matrix"]
  Counts --> DESeq2[["DESeq2 Statistical Model"]]
  DESeq2 --> Volcano(["Volcano & PCA Figures"])

  style FASTQ fill:#ccfbf1,stroke:#2190a4,stroke-width:2px,color:#134e4a
  style QC fill:#fef3c7,stroke:#e5a50a,stroke-width:2px,color:#78350f
  style DESeq2 fill:#f3e8ff,stroke:#9141ac,stroke-width:2px,color:#581c87
  style Volcano fill:#dcfce7,stroke:#2ec27e,stroke-width:2px,color:#14532d`,
  },
  {
    id: "hypothesis-loop",
    title: "Scientific Hypothesis & Experiment Loop",
    description:
      "Standard empirical research workflow from observation to peer-reviewed manuscript",
    kind: "flowchart",
    direction: "LR",
    source: `flowchart LR
  Obs(["Observation"]) --> Hyp["Formulate Hypothesis"]
  Hyp --> Exp["Design & Run Experiment"]
  Exp --> Data[("Collect Dataset")]
  Data --> Stat{"p < 0.05?"}
  Stat -->|"Significant"| Pub(["Publish in Quarto"])
  Stat -.->|"Refine Model"| Hyp

  style Obs fill:#dceafe,stroke:#3584e4,stroke-width:2px,color:#1e3a8a
  style Stat fill:#fef3c7,stroke:#e5a50a,stroke-width:2px,color:#78350f
  style Pub fill:#dcfce7,stroke:#2ec27e,stroke-width:2px,color:#14532d`,
  },
  {
    id: "consort",
    title: "Clinical Trial CONSORT Diagram",
    description:
      "Patient enrollment, randomization, allocation, follow-up, and intention-to-treat analysis",
    kind: "flowchart",
    direction: "TD",
    source: `flowchart TD
  Enroll(["Assessed for Eligibility (n = 420)"]) --> Excl{"Excluded (n = 60)"}
  Excl --> Rand["Randomized (n = 360)"]
  Rand --> ArmA["Treatment Group (n = 180)"]
  Rand --> ArmB["Control Placebo (n = 180)"]
  ArmA --> AnalA(["Analyzed ITT (n = 176)"])
  ArmB --> AnalB(["Analyzed ITT (n = 178)"])

  style Enroll fill:#dceafe,stroke:#3584e4,stroke-width:2px,color:#1e3a8a
  style Excl fill:#fee2e2,stroke:#e01b24,stroke-width:2px,color:#7f1d1d
  style AnalA fill:#dcfce7,stroke:#2ec27e,stroke-width:2px,color:#14532d
  style AnalB fill:#dcfce7,stroke:#2ec27e,stroke-width:2px,color:#14532d`,
  },
  {
    id: "manuscript-mindmap",
    title: "Research Manuscript Architecture (Mindmap)",
    description: "Hierarchical mindmap for planning a reproducible scientific paper",
    kind: "mindmap",
    direction: "TD",
    source: `mindmap
  root((Reproducible Study))
    Introduction
      Literature Review
      Primary Hypothesis
    Methods
      Galaxy Provenance
      Statistical Models
    Results
      Normalized Counts
      Survival Curves
    Discussion
      Clinical Impact
      Limitations`,
  },
  {
    id: "arekyer-sequence",
    title: "Arekyer Galaxy-to-Quarto Provenance Sequence",
    description:
      "Sequence diagram illustrating authenticated dataset fetching from Galaxy Project",
    kind: "sequence",
    direction: "TD",
    source: `sequenceDiagram
  autonumber
  participant Keyring as Secret Vault
  participant Imladris as Arekyer Bridge
  participant Galaxy as Galaxy REST API
  participant Quarto as Quarto R/Py Kernel

  Imladris->>Keyring: Lookup GALAXY_API_KEY
  Keyring-->>Imladris: Secret Token Verified
  Imladris->>Galaxy: GET /api/histories
  Galaxy-->>Imladris: JSON Dataset Metadata
  Imladris->>Quarto: Inject Provenance Chunk
  Quarto->>Galaxy: Fetch Tabular Dataset (httr2)`,
  },
  {
    id: "sandbox-state",
    title: "Reproducible Sandbox Lifecycle (State Diagram)",
    description:
      "State transitions for renv / venv environment locking and Mallorn archiving",
    kind: "state",
    direction: "LR",
    source: `stateDiagram-v2
  direction LR
  state "Initialized (.Rproj)" as Init
  state "Packages Installed" as Deps
  state "Lockfile Snapshotted" as Locked
  state "Rendered Manuscript" as Rendered
  state "Archived (.mallorn)" as Mallorn

  Init --> Deps : install.packages / uv pip
  Deps --> Locked : renv::snapshot()
  Locked --> Rendered : quarto render
  Rendered --> Mallorn : Export Bundle`,
  },
];

const PALETTE_STYLE: Record<
  Exclude<MermaidPalette, "default">,
  { fill: string; stroke: string; color: string }
> = {
  blue: { fill: "#dceafe", stroke: "#3584e4", color: "#1e3a8a" },
  green: { fill: "#dcfce7", stroke: "#2ec27e", color: "#14532d" },
  amber: { fill: "#fef3c7", stroke: "#e5a50a", color: "#78350f" },
  red: { fill: "#fee2e2", stroke: "#e01b24", color: "#7f1d1d" },
  purple: { fill: "#f3e8ff", stroke: "#9141ac", color: "#581c87" },
  teal: { fill: "#ccfbf1", stroke: "#2190a4", color: "#134e4a" },
};

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_]/g, "");
  if (!cleaned) return "N1";
  return /^[0-9]/.test(cleaned) ? `N${cleaned}` : cleaned;
}

function escapeLabel(raw: string): string {
  return raw.replace(/"/g, "'").replace(/\r?\n/g, " ").trim();
}

function unquote(s: string): string {
  const t = s.trim();
  if (
    t.length >= 2 &&
    ((t.startsWith('"') && t.endsWith('"')) ||
      (t.startsWith("'") && t.endsWith("'")))
  ) {
    return t.slice(1, -1);
  }
  return t;
}

function parseDirection(token: string | undefined): MermaidDirection {
  const up = (token ?? "").trim().toUpperCase();
  if (up === "LR" || up === "BT" || up === "RL") return up;
  return "TD";
}

function edgeOperator(style: MermaidEdgeStyle): string {
  switch (style) {
    case "dotted_arrow":
      return "-.->";
    case "thick_arrow":
      return "==>";
    case "solid_line":
      return "---";
    case "bidirectional":
      return "<-->";
    default:
      return "-->";
  }
}

function formatFlowchartNode(node: MermaidNode): string {
  const safe = escapeLabel(node.label);
  const id = sanitizeId(node.id);
  switch (node.shape) {
    case "rounded":
    case "cloud":
      return `${id}("${safe}")`;
    case "stadium":
      return `${id}(["${safe}"])`;
    case "diamond":
      return `${id}{"${safe}"}`;
    case "database":
      return `${id}[("${safe}")]`;
    case "subroutine":
      return `${id}[["${safe}"]]`;
    case "hexagon":
      return `${id}{{"${safe}"}}`;
    case "circle":
      return `${id}(("${safe}"))`;
    case "parallelogram":
      return `${id}[/"${safe}"/]`;
    default:
      return `${id}["${safe}"]`;
  }
}

function formatMindmapNode(node: MermaidNode, isRoot: boolean): string {
  const clean = escapeLabel(node.label) || "Topic";
  const id = sanitizeId(node.id);
  switch (node.shape) {
    case "circle":
      return `${id}((${clean}))`;
    case "rectangle":
      return `${id}[${clean}]`;
    case "hexagon":
    case "diamond":
      return `${id}{{${clean}}}`;
    case "cloud":
      return `${id})${clean}(`;
    default:
      return isRoot ? `${id}((${clean}))` : `${id}(${clean})`;
  }
}

export function parseMermaidGraph(source: string): MermaidGraph {
  let kind: MermaidDiagramKind = "flowchart";
  let direction: MermaidDirection = "TD";
  const nodes: MermaidNode[] = [];
  const edges: MermaidEdge[] = [];
  const nodeMap = new Map<string, MermaidNode>();

  const lines = source.split(/\r?\n/);
  let headerParsed = false;
  let currentSubgraph = "";
  let edgeCounter = 1;
  let autoNodeCounter = 1;

  const indentStack: Array<{ spaces: number; id: string }> = [];

  const ensureNode = (id: string, label?: string, shape: MermaidNodeShape = "rectangle") => {
    const sid = sanitizeId(id);
    const existing = nodeMap.get(sid);
    if (existing) return existing;
    const created: MermaidNode = { id: sid, label: label ?? sid, shape };
    nodes.push(created);
    nodeMap.set(sid, created);
    return created;
  };

  const parseOrGetFlowchartNode = (expr: string): MermaidNode => {
    const t = expr.trim();
    let id = t;
    let label = t;
    let shape: MermaidNodeShape = "rectangle";
    let explicit = false;

    const shapes: Array<[string, string, MermaidNodeShape]> = [
      ["([", "])", "stadium"],
      ["[(", ")]", "database"],
      ["[[", "]]", "subroutine"],
      ["{{", "}}", "hexagon"],
      ["((", "))", "circle"],
      ["[/", "/]", "parallelogram"],
      ["{", "}", "diamond"],
      ["[", "]", "rectangle"],
      ["(", ")", "rounded"],
    ];

    for (const [open, close, sh] of shapes) {
      const idx = t.indexOf(open);
      if (idx >= 0 && t.endsWith(close)) {
        id = t.slice(0, idx);
        label = unquote(t.slice(idx + open.length, t.length - close.length));
        shape = sh;
        explicit = true;
        break;
      }
    }

    const sid = sanitizeId(id);
    const existing = nodeMap.get(sid);
    if (existing) {
      if (explicit) {
        existing.label = label;
        existing.shape = shape;
      }
      if (currentSubgraph && !existing.subgraph) {
        existing.subgraph = currentSubgraph;
      }
      return existing;
    }

    const created: MermaidNode = {
      id: sid,
      label,
      shape,
      ...(currentSubgraph ? { subgraph: currentSubgraph } : {}),
    };
    nodes.push(created);
    nodeMap.set(sid, created);
    return created;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (
      !trimmed ||
      trimmed.startsWith("```") ||
      trimmed.startsWith("%%") ||
      trimmed.startsWith("#|")
    ) {
      continue;
    }

    if (!headerParsed) {
      const lower = trimmed.toLowerCase();
      if (lower.startsWith("flowchart") || lower.startsWith("graph")) {
        kind = "flowchart";
        const parts = trimmed.split(/\s+/);
        direction = parseDirection(parts[1]);
        headerParsed = true;
        continue;
      }
      if (lower.startsWith("mindmap")) {
        kind = "mindmap";
        headerParsed = true;
        continue;
      }
      if (lower.startsWith("sequencediagram")) {
        kind = "sequence";
        headerParsed = true;
        continue;
      }
      if (lower.startsWith("statediagram")) {
        kind = "state";
        headerParsed = true;
        continue;
      }
    }

    if (kind === "mindmap") {
      let spaces = 0;
      for (const ch of rawLine) {
        if (ch === " ") spaces++;
        else if (ch === "\t") spaces += 2;
        else break;
      }
      let mId = `M${autoNodeCounter++}`;
      let mLabel = unquote(trimmed);
      let mShape: MermaidNodeShape = "rounded";
      if (trimmed.includes("((") && trimmed.endsWith("))")) {
        const idx = trimmed.indexOf("((");
        if (idx > 0) mId = sanitizeId(trimmed.slice(0, idx));
        mLabel = unquote(trimmed.slice(idx + 2, -2));
        mShape = "circle";
      } else if (trimmed.includes("{{") && trimmed.endsWith("}}")) {
        const idx = trimmed.indexOf("{{");
        if (idx > 0) mId = sanitizeId(trimmed.slice(0, idx));
        mLabel = unquote(trimmed.slice(idx + 2, -2));
        mShape = "hexagon";
      } else if (trimmed.includes("[") && trimmed.endsWith("]")) {
        const idx = trimmed.indexOf("[");
        if (idx > 0) mId = sanitizeId(trimmed.slice(0, idx));
        mLabel = unquote(trimmed.slice(idx + 1, -1));
        mShape = "rectangle";
      } else if (trimmed.includes("(") && trimmed.endsWith(")")) {
        const idx = trimmed.indexOf("(");
        if (idx > 0) mId = sanitizeId(trimmed.slice(0, idx));
        mLabel = unquote(trimmed.slice(idx + 1, -1));
        mShape = "rounded";
      }

      while (
        indentStack.length > 0 &&
        indentStack[indentStack.length - 1]!.spaces >= spaces
      ) {
        indentStack.pop();
      }
      const parentId =
        indentStack.length > 0
          ? indentStack[indentStack.length - 1]!.id
          : undefined;
      const node: MermaidNode = {
        id: mId,
        label: mLabel,
        shape: mShape,
        ...(parentId ? { parentId } : { palette: "blue" }),
      };
      nodes.push(node);
      nodeMap.set(node.id, node);
      if (parentId) {
        edges.push({
          id: `E${edgeCounter++}`,
          from: parentId,
          to: node.id,
          style: "solid_arrow",
        });
      }
      indentStack.push({ spaces, id: node.id });
      continue;
    }

    if (kind === "sequence") {
      if (trimmed.toLowerCase() === "autonumber") continue;
      if (trimmed.startsWith("participant ") || trimmed.startsWith("actor ")) {
        const rest = trimmed.slice(trimmed.indexOf(" ") + 1).trim();
        const asIdx = rest.indexOf(" as ");
        const pId = asIdx > 0 ? rest.slice(0, asIdx).trim() : rest;
        const pLbl = asIdx > 0 ? unquote(rest.slice(asIdx + 4).trim()) : pId;
        ensureNode(pId, pLbl, "rectangle");
        continue;
      }
      const op = trimmed.includes("-->>")
        ? "-->>"
        : trimmed.includes("->>")
          ? "->>"
          : trimmed.includes("->")
            ? "->"
            : null;
      if (op) {
        const opPos = trimmed.indexOf(op);
        const left = trimmed.slice(0, opPos).trim();
        const rightPart = trimmed.slice(opPos + op.length).trim();
        const colonPos = rightPart.indexOf(":");
        const right =
          colonPos >= 0 ? rightPart.slice(0, colonPos).trim() : rightPart;
        const msg = colonPos >= 0 ? rightPart.slice(colonPos + 1).trim() : "";
        const src = ensureNode(left);
        const dst = ensureNode(right);
        edges.push({
          id: `E${edgeCounter++}`,
          from: src.id,
          to: dst.id,
          ...(msg ? { label: msg } : {}),
          style: op === "-->>" ? "dotted_arrow" : "solid_arrow",
        });
      }
      continue;
    }

    // Flowchart & State parsing
    if (trimmed.startsWith("direction ")) {
      direction = parseDirection(trimmed.slice(10));
      continue;
    }
    if (trimmed.startsWith("subgraph ")) {
      const rest = trimmed.slice(9).trim();
      const brk = rest.indexOf("[");
      currentSubgraph =
        brk >= 0 && rest.endsWith("]")
          ? unquote(rest.slice(brk + 1, -1))
          : unquote(rest);
      continue;
    }
    if (trimmed === "end") {
      currentSubgraph = "";
      continue;
    }
    if (trimmed.startsWith("style ")) {
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 3) {
        const target = nodeMap.get(sanitizeId(parts[1]!));
        if (target) {
          const rules = parts.slice(2).join(" ").toLowerCase();
          if (rules.includes("#3584e4") || rules.includes("#dceafe"))
            target.palette = "blue";
          else if (rules.includes("#2ec27e") || rules.includes("#dcfce7"))
            target.palette = "green";
          else if (rules.includes("#e5a50a") || rules.includes("#fef3c7"))
            target.palette = "amber";
          else if (rules.includes("#e01b24") || rules.includes("#fee2e2"))
            target.palette = "red";
          else if (rules.includes("#9141ac") || rules.includes("#f3e8ff"))
            target.palette = "purple";
          else if (rules.includes("#2190a4") || rules.includes("#ccfbf1"))
            target.palette = "teal";
        }
      }
      continue;
    }
    if (trimmed.startsWith("state ")) {
      const asIdx = trimmed.indexOf(" as ");
      if (asIdx > 6) {
        const rawLbl = unquote(trimmed.slice(6, asIdx).trim());
        const sid = sanitizeId(trimmed.slice(asIdx + 4).trim());
        const existing = nodeMap.get(sid);
        if (existing) existing.label = rawLbl;
        else ensureNode(sid, rawLbl, "rounded");
      }
      continue;
    }

    const arrowOps: Array<[string, MermaidEdgeStyle]> = [
      ["<-->", "bidirectional"],
      ["-.->", "dotted_arrow"],
      ["==>", "thick_arrow"],
      ["-->", "solid_arrow"],
      ["---", "solid_line"],
    ];
    let matched: [string, MermaidEdgeStyle] | null = null;
    let arrowPos = -1;
    for (const pair of arrowOps) {
      const idx = trimmed.indexOf(pair[0]);
      if (idx > 0) {
        matched = pair;
        arrowPos = idx;
        break;
      }
    }

    if (matched && arrowPos > 0) {
      const lhs = trimmed.slice(0, arrowPos).trim();
      let rhs = trimmed.slice(arrowPos + matched[0].length).trim();
      let edgeLabel = "";
      if (rhs.startsWith("|")) {
        const secondPipe = rhs.indexOf("|", 1);
        if (secondPipe > 0) {
          edgeLabel = unquote(rhs.slice(1, secondPipe).trim());
          rhs = rhs.slice(secondPipe + 1).trim();
        }
      } else if (kind === "state" && rhs.includes(":")) {
        const cIdx = rhs.indexOf(":");
        edgeLabel = rhs.slice(cIdx + 1).trim();
        rhs = rhs.slice(0, cIdx).trim();
      }
      const src = parseOrGetFlowchartNode(lhs);
      const dst = parseOrGetFlowchartNode(rhs);
      edges.push({
        id: `E${edgeCounter++}`,
        from: src.id,
        to: dst.id,
        ...(edgeLabel ? { label: edgeLabel } : {}),
        style: matched[1],
      });
    } else {
      parseOrGetFlowchartNode(trimmed);
    }
  }

  return { kind, direction, nodes, edges };
}

export function serializeMermaidGraph(graph: MermaidGraph): string {
  if (graph.kind === "mindmap") {
    const lines = ["mindmap"];
    if (graph.nodes.length === 0) {
      lines.push("  root((Central Topic))");
      return lines.join("\n");
    }
    const parentMap = new Map<string, string>();
    for (const n of graph.nodes) {
      if (n.parentId) parentMap.set(n.id, n.parentId);
    }
    for (const e of graph.edges) {
      if (!parentMap.has(e.to) && e.from !== e.to) parentMap.set(e.to, e.from);
    }
    const root =
      graph.nodes.find((n) => !parentMap.has(n.id)) ?? graph.nodes[0]!;
    const visited = new Set<string>();
    const emit = (node: MermaidNode, depth: number, isRoot: boolean) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      lines.push(`${"  ".repeat(depth)}${formatMindmapNode(node, isRoot)}`);
      for (const child of graph.nodes) {
        if (!visited.has(child.id) && parentMap.get(child.id) === node.id) {
          emit(child, depth + 1, false);
        }
      }
    };
    emit(root, 1, true);
    for (const n of graph.nodes) {
      if (!visited.has(n.id)) emit(n, 2, false);
    }
    return lines.join("\n");
  }

  if (graph.kind === "sequence") {
    const lines = ["sequenceDiagram", "  autonumber"];
    for (const n of graph.nodes) {
      lines.push(`  participant ${sanitizeId(n.id)} as ${escapeLabel(n.label)}`);
    }
    if (graph.edges.length > 0) {
      lines.push("");
      for (const e of graph.edges) {
        const arrow =
          e.style === "dotted_arrow"
            ? "-->>"
            : e.style === "solid_line"
              ? "->"
              : "->>";
        const msg = e.label?.trim() || "Message";
        lines.push(`  ${sanitizeId(e.from)}${arrow}${sanitizeId(e.to)}: ${msg}`);
      }
    }
    return lines.join("\n");
  }

  if (graph.kind === "state") {
    const lines = ["stateDiagram-v2", `  direction ${graph.direction}`];
    for (const n of graph.nodes) {
      lines.push(`  state "${escapeLabel(n.label)}" as ${sanitizeId(n.id)}`);
    }
    if (graph.edges.length > 0) {
      lines.push("");
      for (const e of graph.edges) {
        const lbl = e.label?.trim();
        lines.push(
          lbl
            ? `  ${sanitizeId(e.from)} --> ${sanitizeId(e.to)} : ${lbl}`
            : `  ${sanitizeId(e.from)} --> ${sanitizeId(e.to)}`
        );
      }
    }
    return lines.join("\n");
  }

  // Flowchart
  const lines = [`flowchart ${graph.direction}`];
  if (graph.nodes.length === 0) {
    lines.push('  Start(["Start"]) --> End(["End"])');
    return lines.join("\n");
  }
  const subgraphs = new Map<string, MermaidNode[]>();
  const topNodes: MermaidNode[] = [];
  for (const n of graph.nodes) {
    const sg = n.subgraph?.trim();
    if (sg) {
      const list = subgraphs.get(sg) ?? [];
      list.push(n);
      subgraphs.set(sg, list);
    } else {
      topNodes.push(n);
    }
  }
  for (const n of topNodes) {
    lines.push(`  ${formatFlowchartNode(n)}`);
  }
  let sgIdx = 1;
  for (const [title, sgNodes] of subgraphs.entries()) {
    lines.push(`  subgraph SG${sgIdx++} ["${escapeLabel(title)}"]`);
    for (const n of sgNodes) {
      lines.push(`    ${formatFlowchartNode(n)}`);
    }
    lines.push("  end");
  }
  if (graph.edges.length > 0) {
    lines.push("");
    for (const e of graph.edges) {
      const op = edgeOperator(e.style);
      const lbl = e.label?.trim();
      if (lbl) {
        lines.push(
          `  ${sanitizeId(e.from)} ${op}|"${escapeLabel(lbl).replace(/\|/g, "/")}"| ${sanitizeId(e.to)}`
        );
      } else {
        lines.push(`  ${sanitizeId(e.from)} ${op} ${sanitizeId(e.to)}`);
      }
    }
  }
  const styled = graph.nodes.filter(
    (n) => n.palette && n.palette !== "default"
  );
  if (styled.length > 0) {
    lines.push("");
    for (const n of styled) {
      const pal = n.palette as Exclude<MermaidPalette, "default">;
      const st = PALETTE_STYLE[pal];
      if (st) {
        lines.push(
          `  style ${sanitizeId(n.id)} fill:${st.fill},stroke:${st.stroke},stroke-width:2px,color:${st.color}`
        );
      }
    }
  }
  return lines.join("\n");
}
