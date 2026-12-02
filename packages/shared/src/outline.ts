// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface OutlineItem {
  id: string;
  title: string;
  level: number;
  line: number; // 1-based line number
  kind: "heading" | "chunk" | "section" | "function" | "class";
}

export interface CrossRefLabel {
  label: string;
  kind: "fig" | "tbl" | "eq" | "sec" | "lst" | "other";
  line: number;
  caption?: string;
}

export interface ManuscriptStats {
  words: number;
  characters: number;
  lines: number;
  paragraphs: number;
  headings: number;
  codeChunks: number;
  citations: number;
  equations: number;
  readingTimeMinutes: number;
}

export function extractDocumentOutline(
  content: string,
  filename?: string
): OutlineItem[] {
  const lines = content.split(/\r?\n/);
  const items: OutlineItem[] = [];
  const ext = (filename?.split(".").pop() ?? "").toLowerCase();
  const isLatex = ext === "tex" || ext === "latex";
  const isPython = ext === "py";
  const isR = ext === "r";

  let inFence = false;
  let inFrontmatter = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx] ?? "";
    const trimmed = raw.trim();
    const lineNum = idx + 1;

    if (idx === 0 && trimmed === "---") {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (trimmed === "---" || trimmed === "...") inFrontmatter = false;
      continue;
    }

    if (trimmed.startsWith("```")) {
      if (!inFence) {
        inFence = true;
        const chunkMatch = /^```\{\s*([A-Za-z0-9_+-]+)(?:\s+([^},]+))?/.exec(
          trimmed
        );
        if (chunkMatch) {
          const lang = chunkMatch[1]!;
          let label = chunkMatch[2]?.trim() ?? "";
          // Peek at next lines for #| label:
          for (let p = idx + 1; p < Math.min(lines.length, idx + 6); p++) {
            const nextTrim = (lines[p] ?? "").trim();
            if (!nextTrim.startsWith("#|")) break;
            const lblM = /^#\|\s*label\s*:\s*(.+)$/.exec(nextTrim);
            if (lblM) {
              label = lblM[1]!.trim();
              break;
            }
          }
          items.push({
            id: `chunk-${lineNum}`,
            title: label ? `${lang}: ${label}` : `${lang} chunk (L${lineNum})`,
            level: 3,
            line: lineNum,
            kind: "chunk",
          });
        }
      } else {
        inFence = false;
      }
      continue;
    }

    if (inFence) continue;

    if (isLatex) {
      const secMatch =
        /^\\(part|chapter|section|subsection|subsubsection)\*?\{([^}]+)\}/.exec(
          trimmed
        );
      if (secMatch) {
        const cmd = secMatch[1]!;
        const level =
          cmd === "part" || cmd === "chapter"
            ? 1
            : cmd === "section"
              ? 1
              : cmd === "subsection"
                ? 2
                : 3;
        items.push({
          id: `sec-${lineNum}`,
          title: secMatch[2]!.trim(),
          level,
          line: lineNum,
          kind: "section",
        });
      }
      continue;
    }

    if (isPython) {
      const clsM = /^class\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(trimmed);
      if (clsM) {
        items.push({
          id: `cls-${lineNum}`,
          title: clsM[1]!,
          level: 1,
          line: lineNum,
          kind: "class",
        });
        continue;
      }
      const defM = /^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(trimmed);
      if (defM) {
        items.push({
          id: `fn-${lineNum}`,
          title: defM[1]!,
          level: raw.startsWith(" ") || raw.startsWith("\t") ? 2 : 1,
          line: lineNum,
          kind: "function",
        });
      }
      continue;
    }

    if (isR) {
      const rSec = /^#\s+(.+?)\s*[-=#]{4,}\s*$/.exec(trimmed);
      if (rSec) {
        items.push({
          id: `rsec-${lineNum}`,
          title: rSec[1]!.trim(),
          level: 1,
          line: lineNum,
          kind: "section",
        });
        continue;
      }
      const rFn = /^([A-Za-z._][A-Za-z0-9._]*)\s*(?:<-|=)\s*function\s*\(/.exec(
        trimmed
      );
      if (rFn) {
        items.push({
          id: `rfn-${lineNum}`,
          title: rFn[1]!,
          level: 2,
          line: lineNum,
          kind: "function",
        });
      }
      continue;
    }

    // Markdown / Quarto headings
    const mdHeading = /^(#{1,6})\s+(.+?)(?:\s*#+\s*)?$/.exec(trimmed);
    if (mdHeading) {
      const title = mdHeading[2]!.replace(/\s*\{#[^}]+\}\s*$/, "").trim();
      items.push({
        id: `h-${lineNum}`,
        title,
        level: mdHeading[1]!.length,
        line: lineNum,
        kind: "heading",
      });
    }
  }

  return items;
}

function classifyLabelKind(label: string): CrossRefLabel["kind"] {
  const lower = label.toLowerCase();
  if (lower.startsWith("fig-") || lower.startsWith("fig:")) return "fig";
  if (lower.startsWith("tbl-") || lower.startsWith("tab:")) return "tbl";
  if (lower.startsWith("eq-") || lower.startsWith("eq:")) return "eq";
  if (lower.startsWith("sec-") || lower.startsWith("sec:")) return "sec";
  if (lower.startsWith("lst-") || lower.startsWith("lst:")) return "lst";
  return "other";
}

export function extractCrossRefLabels(content: string): CrossRefLabel[] {
  const lines = content.split(/\r?\n/);
  const labels: CrossRefLabel[] = [];
  const seen = new Set<string>();

  const add = (label: string, line: number, caption?: string) => {
    const clean = label.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    labels.push({
      label: clean,
      kind: classifyLabelKind(clean),
      line,
      ...(caption ? { caption } : {}),
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const lineNum = i + 1;

    // Quarto chunk `#| label: fig-foo`
    const qLabel = /^\s*#\|\s*label\s*:\s*([A-Za-z0-9_:-]+)/.exec(line);
    if (qLabel) {
      let caption: string | undefined;
      for (let j = i + 1; j < Math.min(lines.length, i + 5); j++) {
        const capM = /^\s*#\|\s*(?:fig-cap|tbl-cap)\s*:\s*["']?([^"'\n]+)["']?/.exec(
          lines[j] ?? ""
        );
        if (capM) {
          caption = capM[1]!.trim();
          break;
        }
      }
      add(qLabel[1]!, lineNum, caption);
    }

    // Markdown/Quarto `{#fig-foo}` / `{#sec-intro}` / `{#eq-model}`
    for (const m of line.matchAll(/\{#([A-Za-z0-9_:-]+)(?:\s|})/g)) {
      add(m[1]!, lineNum);
    }

    // LaTeX `\label{fig:foo}`
    for (const m of line.matchAll(/\\label\{([^}]+)\}/g)) {
      add(m[1]!, lineNum);
    }
  }

  return labels;
}

export function analyzeManuscriptStats(content: string): ManuscriptStats {
  const lines = content.length === 0 ? [] : content.split(/\r?\n/);
  const stripped = content
    // Strip YAML frontmatter
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    // Strip fenced code blocks from prose word count
    .replace(/```[\s\S]*?```/g, " ");

  const words = stripped
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && /[A-Za-z0-9]/.test(w)).length;

  const paragraphs = stripped
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean).length;

  let headings = 0;
  let codeChunks = 0;
  let inFence = false;
  for (const ln of lines) {
    const t = ln.trim();
    if (t.startsWith("```")) {
      if (!inFence) {
        inFence = true;
        codeChunks++;
      } else {
        inFence = false;
      }
      continue;
    }
    if (!inFence && (/^#{1,6}\s+/.test(t) || /^\\(?:sub)*section\*?\{/.test(t))) {
      headings++;
    }
  }

  const citationKeys = new Set<string>();
  for (const m of content.matchAll(/@([A-Za-z][A-Za-z0-9_:-]{2,})/g)) {
    const key = m[1]!;
    if (!key.startsWith("fig-") && !key.startsWith("tbl-") && !key.startsWith("eq-") && !key.startsWith("sec-")) {
      citationKeys.add(key);
    }
  }
  for (const m of content.matchAll(/\\cite[a-z]*\{([^}]+)\}/g)) {
    for (const k of m[1]!.split(",")) {
      if (k.trim()) citationKeys.add(k.trim());
    }
  }

  const displayEqs = (content.match(/\$\$[\s\S]*?\$\$/g) ?? []).length;
  const envEqs = (content.match(/\\begin\{(?:equation|align|gather)\*?\}/g) ?? []).length;

  return {
    words,
    characters: content.length,
    lines: lines.length,
    paragraphs,
    headings,
    codeChunks,
    citations: citationKeys.size,
    equations: displayEqs + envEqs,
    readingTimeMinutes: Math.max(1, Math.ceil(words / 220)),
  };
}
