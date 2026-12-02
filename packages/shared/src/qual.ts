// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { erfcApprox } from "./elbereth.js";

export interface QualCode {
  id: string;
  label: string;
  color: string;
  domain?: string;
  parentId?: string | null;
  description?: string;
}

export interface QualSegment {
  id: string;
  docPath: string;
  lineStart: number;
  lineEnd: number;
  byteStart?: number;
  byteEnd?: number;
  excerpt: string;
  codeId: string;
  domain: string;
  coderId: string;
  valence?: string;
  entityId?: string | null;
  confidence?: string | null;
  citationKey?: string | null;
  sourceUri?: string | null;
  sdvHash: string;
  createdUtc?: string;
}

export interface QualAuditEntry {
  id: string;
  timestampUtc: string;
  userId: string;
  action: string;
  targetTable: string;
  targetId: string;
  previousJson?: string | null;
  newJson?: string | null;
  rationale?: string | null;
}

export interface QualEvidenceRow {
  spanId: string;
  docPath: string;
  lineStart: number;
  lineEnd: number;
  codeId: string;
  coderId: string;
  domain: string;
  valence: string;
  entityId: string;
  excerpt: string;
  sdvHash: string;
}

export interface QualGraphNode {
  intId: number;
  id: string;
  label: string;
  nodeType: "code" | "entity" | "document";
  domainCategory: string;
  colorHex: string;
  groundedness: number;
  density: number;
  sdvVerified: boolean;
  x: number;
  y: number;
}

export interface QualGraphEdge {
  intId: number;
  id: string;
  sourceInt: number;
  targetInt: number;
  sourceId: string;
  targetId: string;
  interaction: string;
  weight: number;
  evidenceSpanId?: string | null;
}

export interface QualGraph {
  name: string;
  domain: string;
  nodes: QualGraphNode[];
  edges: QualGraphEdge[];
}

export interface KappaResult {
  metricName: string;
  statistic: number;
  ciLower: number;
  ciUpper: number;
  observedAgreement: number;
  expectedAgreement: number;
  zScore: number;
  pValue: number;
  nUnits: number;
  nRaters: number;
  nCategories: number;
  interpretation: string;
}

export interface FisherResult {
  codeA?: string;
  codeB?: string;
  a: number;
  b: number;
  c: number;
  d: number;
  oddsRatio: number;
  orCiLow: number;
  orCiHigh: number;
  pValueTwoSided: number;
  qValueBh?: number;
  chi2Stat: number;
  chi2PValue: number;
}

export interface SaturationPoint {
  docIndex: number;
  docName: string;
  uniqueCodesInDoc: number;
  newCodesAdded: number;
  cumulativeUniqueCodes: number;
}

export interface QualBiostatReport {
  totalSegments: number;
  uniqueCodes: number;
  uniqueCoders: number;
  uniqueDocuments: number;
  cohensKappa: KappaResult;
  fleissKappa: KappaResult;
  krippendorffAlpha: KappaResult;
  codeIds: string[];
  cooccurrenceMatrix: number[][];
  enrichments: FisherResult[];
  saturationCurve: SaturationPoint[];
  codeFrequencies: Record<string, number>;
}

// ============================================================================
// Pure-JS FIPS 180-4 SHA-256 (browser + Node safe, zero external dependencies)
// ============================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8Bytes(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
    }
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) {
      bytes.push(
        0xe0 | (cp >> 12),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Pure-JS synchronous SHA-256 hex digest (FIPS 180-4) for Source Data Verification (SDV).
 * Safe in both browsers and Node.js.
 */
export function computeSdvHashSync(text: string): string {
  const msg = utf8Bytes(text);
  const bitLen = msg.length * 8;
  const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  const hiBits = Math.floor(bitLen / 0x100000000);
  const loBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hiBits, false);
  view.setUint32(paddedLen - 4, loBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

// ============================================================================
// Lossless Pandoc/Quarto {.qual ...} Bracketed Span Parser & Serializer
// ============================================================================

interface ProtectedRange {
  start: number;
  end: number;
}

function findProtectedRanges(doc: string): ProtectedRange[] {
  const ranges: ProtectedRange[] = [];
  const len = doc.length;
  let i = 0;
  let atLineStart = true;

  if (doc.startsWith("---\n") || doc.startsWith("---\r\n")) {
    let cur = doc.indexOf("\n") + 1;
    while (cur < len) {
      const nextNl = doc.indexOf("\n", cur);
      const ln = (nextNl >= 0 ? doc.slice(cur, nextNl) : doc.slice(cur)).trim();
      if (ln === "---" || ln === "...") {
        const fmEnd = nextNl >= 0 ? nextNl + 1 : len;
        ranges.push({ start: 0, end: fmEnd });
        i = fmEnd;
        break;
      }
      if (nextNl < 0) break;
      cur = nextNl + 1;
    }
  }

  while (i < len) {
    const c = doc[i]!;
    if (atLineStart) {
      let p = i;
      while (p < len && (doc[p] === " " || doc[p] === "\t")) p++;
      if (
        p + 2 < len &&
        ((doc[p] === "`" && doc[p + 1] === "`" && doc[p + 2] === "`") ||
          (doc[p] === "~" && doc[p + 1] === "~" && doc[p + 2] === "~"))
      ) {
        const fenceChar = doc[p]!;
        let fenceLen = 0;
        while (p + fenceLen < len && doc[p + fenceLen] === fenceChar) fenceLen++;
        const fenceStart = i;
        const nl = doc.indexOf("\n", p + fenceLen);
        if (nl < 0) {
          ranges.push({ start: fenceStart, end: len });
          break;
        }
        let cur = nl + 1;
        let fenceEnd = len;
        while (cur < len) {
          let q = cur;
          while (q < len && (doc[q] === " " || doc[q] === "\t")) q++;
          let closeCnt = 0;
          while (q + closeCnt < len && doc[q + closeCnt] === fenceChar) closeCnt++;
          const nextNl = doc.indexOf("\n", cur);
          if (closeCnt >= fenceLen) {
            let after = q + closeCnt;
            while (after < len && (doc[after] === " " || doc[after] === "\t" || doc[after] === "\r")) after++;
            if (after >= len || doc[after] === "\n") {
              fenceEnd = nextNl >= 0 ? nextNl + 1 : len;
              break;
            }
          }
          if (nextNl < 0) break;
          cur = nextNl + 1;
        }
        ranges.push({ start: fenceStart, end: fenceEnd });
        i = fenceEnd;
        atLineStart = true;
        continue;
      }
    }

    if (c === "`") {
      const tickStart = i;
      let tickLen = 0;
      while (i < len && doc[i] === "`") {
        tickLen++;
        i++;
      }
      let closePos = -1;
      let search = i;
      while (search < len) {
        if (doc[search] === "`") {
          let cnt = 0;
          let s2 = search;
          while (s2 < len && doc[s2] === "`") {
            cnt++;
            s2++;
          }
          if (cnt === tickLen) {
            closePos = s2;
            break;
          }
          search = s2;
          continue;
        }
        if (doc[search] === "\n" && search + 1 < len && doc[search + 1] === "\n") {
          break;
        }
        search++;
      }
      if (closePos > 0) {
        ranges.push({ start: tickStart, end: closePos });
        i = closePos;
        atLineStart = false;
        continue;
      }
      continue;
    }

    atLineStart = c === "\n";
    i++;
  }
  return ranges;
}

function isInProtected(pos: number, ranges: ProtectedRange[]): boolean {
  for (const r of ranges) {
    if (pos >= r.start && pos < r.end) return true;
    if (r.start > pos) break;
  }
  return false;
}

function buildLineOffsets(doc: string): number[] {
  const starts = [0];
  for (let i = 0; i < doc.length; i++) {
    if (doc[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function offsetToLine1Based(offset: number, lineOffsets: number[]): number {
  let lo = 0;
  let hi = lineOffsets.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineOffsets[mid]! <= offset) lo = mid + 1;
    else hi = mid - 1;
  }
  return Math.max(1, hi + 1);
}

function extractLinesSlice(doc: string, lineStart: number, lineEnd: number): string {
  const lines = doc.split("\n");
  if (lines.length === 0) return "";
  const s = Math.max(0, Math.min(lines.length - 1, lineStart - 1));
  const e = Math.max(s, Math.min(lines.length - 1, lineEnd - 1));
  return lines.slice(s, e + 1).join("\n");
}

function hasQualClass(rawAttrs: string): boolean {
  const rx = /(?:^|\s)\.qual(?=$|\s|}|=)/;
  return rx.test(rawAttrs);
}

function tryMatchSpanAt(
  doc: string,
  openPos: number
): { fullEnd: number; excerpt: string; attrBlock: string } | null {
  const len = doc.length;
  if (openPos < 0 || openPos >= len || doc[openPos] !== "[") return null;
  if (openPos > 0 && (doc[openPos - 1] === "\\" || doc[openPos - 1] === "!")) {
    return null;
  }

  let depth = 0;
  let i = openPos;
  let closePos = -1;
  while (i < len) {
    const c = doc[i]!;
    if (c === "\\" && i + 1 < len) {
      i += 2;
      continue;
    }
    if (c === "[") depth++;
    else if (c === "]") {
      depth--;
      if (depth === 0) {
        closePos = i;
        break;
      }
    }
    i++;
  }
  if (closePos < 0 || closePos + 1 >= len || doc[closePos + 1] !== "{") {
    return null;
  }

  const braceOpen = closePos + 1;
  let j = braceOpen + 1;
  let inQuote = false;
  let quoteChar = '"';
  let braceClose = -1;
  while (j < len) {
    const c = doc[j]!;
    if (inQuote) {
      if (c === "\\" && j + 1 < len) {
        j += 2;
        continue;
      }
      if (c === quoteChar) inQuote = false;
    } else {
      if (c === '"' || c === "'") {
        inQuote = true;
        quoteChar = c;
      } else if (c === "}") {
        braceClose = j;
        break;
      } else if (c === "\n") {
        return null;
      }
    }
    j++;
  }
  if (braceClose < 0) return null;

  const rawAttrs = doc.slice(braceOpen + 1, braceClose).trim();
  if (!hasQualClass(rawAttrs)) return null;

  return {
    fullEnd: braceClose + 1,
    excerpt: doc.slice(openPos + 1, closePos),
    attrBlock: rawAttrs,
  };
}

function parseAttributes(rawAttrs: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  const len = rawAttrs.length;
  while (i < len) {
    while (i < len && /\s/.test(rawAttrs[i]!)) i++;
    if (i >= len) break;

    if (rawAttrs[i] === ".") {
      while (i < len && !/\s/.test(rawAttrs[i]!)) i++;
      continue;
    }
    if (rawAttrs[i] === "#") {
      const s = i + 1;
      i++;
      while (i < len && !/\s/.test(rawAttrs[i]!)) i++;
      out.id = rawAttrs.slice(s, i);
      continue;
    }

    const keyStart = i;
    while (i < len && !/\s/.test(rawAttrs[i]!) && rawAttrs[i] !== "=") i++;
    const key = rawAttrs.slice(keyStart, i).trim();
    while (i < len && /\s/.test(rawAttrs[i]!)) i++;
    if (i >= len || rawAttrs[i] !== "=") continue;
    i++;
    while (i < len && /\s/.test(rawAttrs[i]!)) i++;
    if (i >= len) break;

    let val = "";
    if (rawAttrs[i] === '"' || rawAttrs[i] === "'") {
      const qc = rawAttrs[i]!;
      i++;
      while (i < len) {
        const c = rawAttrs[i]!;
        if (c === "\\" && i + 1 < len) {
          const next = rawAttrs[i + 1]!;
          if (next === qc || next === "\\") {
            val += next;
            i += 2;
            continue;
          }
        }
        if (c === qc) {
          i++;
          break;
        }
        val += c;
        i++;
      }
    } else {
      const vs = i;
      while (i < len && !/\s/.test(rawAttrs[i]!)) i++;
      val = rawAttrs.slice(vs, i);
    }
    if (key) out[key] = val;
  }
  return out;
}

export function parseQualSpans(text: string, docPath = ""): QualSegment[] {
  if (!text || !text.includes(".qual")) return [];
  const protectedRanges = findProtectedRanges(text);
  const lineOffsets = buildLineOffsets(text);
  const segments: QualSegment[] = [];
  let i = 0;
  let seq = 1;

  while (i < text.length) {
    if (text[i] === "[" && !isInProtected(i, protectedRanges)) {
      const matched = tryMatchSpanAt(text, i);
      if (matched) {
        const attrs = parseAttributes(matched.attrBlock);
        const lineStart = offsetToLine1Based(i, lineOffsets);
        const lineEnd = offsetToLine1Based(
          Math.max(i, matched.fullEnd - 1),
          lineOffsets
        );
        const slice = extractLinesSlice(text, lineStart, lineEnd);
        const sdvHash = computeSdvHashSync(slice);
        const id =
          attrs.id ||
          `q-${computeSdvHashSync(`${docPath}:${i}:${seq++}`).slice(0, 8)}`;
        segments.push({
          id,
          docPath,
          lineStart,
          lineEnd,
          byteStart: i,
          byteEnd: matched.fullEnd,
          excerpt: matched.excerpt,
          codeId: attrs.code ?? "",
          domain: attrs.domain ?? "general",
          coderId: attrs.coder ?? "",
          valence: attrs.valence ?? "",
          entityId: attrs.entity || null,
          confidence: attrs.confidence || null,
          citationKey: attrs.ref || null,
          sourceUri: attrs.uri || null,
          sdvHash,
          createdUtc: attrs.created ?? "",
        });
        i = matched.fullEnd;
        continue;
      }
    }
    i++;
  }
  return segments;
}

export interface WrapQualSpanOptions {
  id?: string;
  codeId: string;
  coderId?: string;
  domain?: string;
  valence?: string;
  entityId?: string;
  confidence?: string;
  citationKey?: string;
  sourceUri?: string;
  createdUtc?: string;
}

function escapeAttr(val: string): string {
  return val
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]/g, " ");
}

export function wrapQualSpan(text: string, opts: WrapQualSpanOptions): string {
  const id =
    opts.id?.trim() ||
    `q-${computeSdvHashSync(`${text}:${opts.codeId}:${opts.coderId ?? ""}`).slice(0, 8)}`;
  const parts: string[] = [`.qual`, `id="${escapeAttr(id)}"`];
  if (opts.domain) parts.push(`domain="${escapeAttr(opts.domain)}"`);
  if (opts.codeId) parts.push(`code="${escapeAttr(opts.codeId)}"`);
  if (opts.valence) parts.push(`valence="${escapeAttr(opts.valence)}"`);
  if (opts.entityId) parts.push(`entity="${escapeAttr(opts.entityId)}"`);
  if (opts.coderId) parts.push(`coder="${escapeAttr(opts.coderId)}"`);
  if (opts.confidence) parts.push(`confidence="${escapeAttr(opts.confidence)}"`);
  if (opts.citationKey) parts.push(`ref="${escapeAttr(opts.citationKey)}"`);
  if (opts.sourceUri) parts.push(`uri="${escapeAttr(opts.sourceUri)}"`);
  if (opts.createdUtc) parts.push(`created="${escapeAttr(opts.createdUtc)}"`);
  return `[${text}]{${parts.join(" ")}}`;
}

export function stripQualSpans(
  text: string,
  visibleOnlyToCoder?: string | null
): string {
  if (!text.includes(".qual")) return text;
  const spans = parseQualSpans(text);
  if (spans.length === 0) return text;
  let out = "";
  let cursor = 0;
  for (const sp of spans) {
    const s = sp.byteStart ?? cursor;
    const e = sp.byteEnd ?? s;
    out += text.slice(cursor, s);
    if (visibleOnlyToCoder && sp.coderId === visibleOnlyToCoder) {
      out += text.slice(s, e);
    } else {
      out += sp.excerpt;
    }
    cursor = e;
  }
  out += text.slice(cursor);
  return out;
}

// ============================================================================
// Biostatistical IRR & Enrichment Engines (faithful port of QualStatsEngine.vala)
// ============================================================================

function interpretKappa(k: number): string {
  if (Number.isNaN(k)) return "Insufficient Data";
  if (k < 0.0) return "Poor (< 0.00)";
  if (k < 0.2) return "Slight (0.00–0.20)";
  if (k < 0.4) return "Fair (0.21–0.40)";
  if (k < 0.6) return "Moderate (0.41–0.60)";
  if (k < 0.8) return "Substantial (0.61–0.80)";
  return "Almost Perfect (0.81–1.00)";
}

function emptyKappa(metricName: string, interpretation = "Insufficient Data"): KappaResult {
  return {
    metricName,
    statistic: 0,
    ciLower: 0,
    ciUpper: 0,
    observedAgreement: 0,
    expectedAgreement: 0,
    zScore: 0,
    pValue: 1,
    nUnits: 0,
    nRaters: 0,
    nCategories: 0,
    interpretation,
  };
}

export function computeCohensKappa(
  ratingsA: string[],
  ratingsB: string[]
): KappaResult {
  const n = Math.min(ratingsA.length, ratingsB.length);
  if (n === 0) return emptyKappa("Cohen's Kappa");

  const catMap = new Map<string, number>();
  const cats: string[] = [];
  let validN = 0;
  for (let i = 0; i < n; i++) {
    const a = ratingsA[i] ?? "";
    const b = ratingsB[i] ?? "";
    if (!a || !b) continue;
    validN++;
    if (!catMap.has(a)) {
      catMap.set(a, cats.length);
      cats.push(a);
    }
    if (!catMap.has(b)) {
      catMap.set(b, cats.length);
      cats.push(b);
    }
  }
  const k = cats.length;
  if (validN === 0 || k === 0) return emptyKappa("Cohen's Kappa");

  const mat: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const rowSum = new Array<number>(k).fill(0);
  const colSum = new Array<number>(k).fill(0);

  for (let i = 0; i < n; i++) {
    const a = ratingsA[i] ?? "";
    const b = ratingsB[i] ?? "";
    if (!a || !b) continue;
    const r = catMap.get(a)!;
    const c = catMap.get(b)!;
    mat[r]![c] = (mat[r]![c] ?? 0) + 1;
    rowSum[r] = (rowSum[r] ?? 0) + 1;
    colSum[c] = (colSum[c] ?? 0) + 1;
  }

  let diag = 0;
  let peNum = 0;
  let p3Sum = 0;
  for (let j = 0; j < k; j++) {
    diag += mat[j]![j] ?? 0;
    const pr = (rowSum[j] ?? 0) / validN;
    const pc = (colSum[j] ?? 0) / validN;
    peNum += pr * pc;
    p3Sum += pr * pc * (pr + pc);
  }

  const po = diag / validN;
  const pe = peNum;
  const kappa = Math.abs(1 - pe) < 1e-15 ? 1.0 : (po - pe) / (1 - pe);

  const denom = (1 - pe) * Math.sqrt(validN);
  const numVar = pe + pe * pe - p3Sum;
  let z = 0;
  let pval = 1;
  if (denom > 1e-15 && numVar > 1e-15) {
    const se0 = Math.sqrt(numVar) / denom;
    z = kappa / se0;
    pval = erfcApprox(Math.abs(z) / Math.SQRT2);
  }

  const se1 =
    1 - pe > 1e-15 && validN > 0
      ? Math.sqrt((po * (1 - po)) / (validN * (1 - pe) * (1 - pe)))
      : 0;
  const ciLower = Math.max(-1, Math.min(1, kappa - 1.959964 * se1));
  const ciUpper = Math.max(-1, Math.min(1, kappa + 1.959964 * se1));

  return {
    metricName: "Cohen's Kappa",
    statistic: kappa,
    ciLower,
    ciUpper,
    observedAgreement: po,
    expectedAgreement: pe,
    zScore: z,
    pValue: Math.max(0, Math.min(1, pval)),
    nUnits: validN,
    nRaters: 2,
    nCategories: k,
    interpretation: interpretKappa(kappa),
  };
}

/**
 * Fleiss' Kappa on an N_subjects x K_categories count matrix where each row sums to m raters.
 */
export function computeFleissKappa(matrix: number[][]): KappaResult {
  const nSubjects = matrix.length;
  const nCategories = nSubjects > 0 ? matrix[0]!.length : 0;
  if (nSubjects === 0 || nCategories === 0) return emptyKappa("Fleiss' Kappa");

  let m = 0;
  for (let j = 0; j < nCategories; j++) m += matrix[0]![j] ?? 0;
  if (m < 2) {
    return {
      ...emptyKappa("Fleiss' Kappa"),
      nUnits: nSubjects,
      nRaters: m,
      nCategories,
    };
  }

  const totalRatings = nSubjects * m;
  const pj = new Array<number>(nCategories).fill(0);
  for (let j = 0; j < nCategories; j++) {
    let colTot = 0;
    for (let i = 0; i < nSubjects; i++) colTot += matrix[i]![j] ?? 0;
    pj[j] = colTot / totalRatings;
  }

  let sumPi = 0;
  const mPair = m * (m - 1);
  for (let i = 0; i < nSubjects; i++) {
    let sqSum = 0;
    for (let j = 0; j < nCategories; j++) {
      const nij = matrix[i]![j] ?? 0;
      sqSum += nij * nij;
    }
    sumPi += (sqSum - m) / mPair;
  }

  const pBar = sumPi / nSubjects;
  let peBar = 0;
  let pjCube = 0;
  for (let j = 0; j < nCategories; j++) {
    const p = pj[j]!;
    peBar += p * p;
    pjCube += p * p * p;
  }

  const kappa = Math.abs(1 - peBar) < 1e-15 ? 1.0 : (pBar - peBar) / (1 - peBar);
  const varNum = 2 * (peBar - (2 * m - 3) * peBar * peBar + 2 * (m - 2) * pjCube);
  const varDen = nSubjects * mPair * (1 - peBar) * (1 - peBar);
  let z = 0;
  let pval = 1;
  if (varDen > 1e-15 && varNum > 1e-15) {
    const se = Math.sqrt(varNum / varDen);
    z = kappa / se;
    pval = erfcApprox(Math.abs(z) / Math.SQRT2);
  }

  return {
    metricName: "Fleiss' Kappa",
    statistic: kappa,
    ciLower: Math.max(-1, kappa - 1.959964 * (varDen > 1e-15 && varNum > 1e-15 ? Math.sqrt(varNum / varDen) : 0)),
    ciUpper: Math.min(1, kappa + 1.959964 * (varDen > 1e-15 && varNum > 1e-15 ? Math.sqrt(varNum / varDen) : 0)),
    observedAgreement: pBar,
    expectedAgreement: peBar,
    zScore: z,
    pValue: Math.max(0, Math.min(1, pval)),
    nUnits: nSubjects,
    nRaters: m,
    nCategories,
    interpretation: interpretKappa(kappa),
  };
}

/**
 * Krippendorff's Alpha (nominal) on units: array of rating lists per unit
 * (each element is an array of non-empty category strings or null/undefined for missing).
 */
export function computeKrippendorffAlpha(
  units: Array<Array<string | number | null | undefined>>
): KappaResult {
  const metricName = "Krippendorff's Alpha (Nominal)";
  if (units.length === 0) return emptyKappa(metricName);

  const catSet = new Set<string>();
  let maxRaters = 0;
  for (const unit of units) {
    if (unit.length > maxRaters) maxRaters = unit.length;
    for (const v of unit) {
      if (v !== null && v !== undefined && v !== "" && v !== -1) {
        catSet.add(String(v));
      }
    }
  }
  const cats = [...catSet].sort();
  const k = cats.length;
  if (k === 0) return emptyKappa(metricName, "Insufficient Data (0 ratings)");
  if (k === 1) {
    return {
      metricName,
      statistic: 1.0,
      ciLower: 1.0,
      ciUpper: 1.0,
      observedAgreement: 1.0,
      expectedAgreement: 1.0,
      zScore: 0,
      pValue: 1,
      nUnits: units.length,
      nRaters: maxRaters,
      nCategories: 1,
      interpretation: interpretKappa(1.0),
    };
  }

  const valToIdx = new Map<string, number>();
  cats.forEach((c, idx) => valToIdx.set(c, idx));

  const oMat: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  let pairableUnits = 0;

  for (const unit of units) {
    let mu = 0;
    const counts = new Array<number>(k).fill(0);
    for (const v of unit) {
      if (v !== null && v !== undefined && v !== "" && v !== -1) {
        mu++;
        const idx = valToIdx.get(String(v))!;
        counts[idx] = (counts[idx] ?? 0) + 1;
      }
    }
    if (mu < 2) continue;
    pairableUnits++;
    const denom = mu - 1;
    for (let c = 0; c < k; c++) {
      const uc = counts[c] ?? 0;
      if (uc === 0) continue;
      oMat[c]![c] = (oMat[c]![c] ?? 0) + (uc * (uc - 1)) / denom;
      for (let l = c + 1; l < k; l++) {
        const ul = counts[l] ?? 0;
        if (ul === 0) continue;
        const contrib = (uc * ul) / denom;
        oMat[c]![l] = (oMat[c]![l] ?? 0) + contrib;
        oMat[l]![c] = (oMat[l]![c] ?? 0) + contrib;
      }
    }
  }

  if (pairableUnits === 0) return emptyKappa(metricName);

  const nc = new Array<number>(k).fill(0);
  let nTotal = 0;
  for (let c = 0; c < k; c++) {
    let rowS = 0;
    for (let l = 0; l < k; l++) rowS += oMat[c]![l] ?? 0;
    nc[c] = rowS;
    nTotal += rowS;
  }
  if (nTotal <= 1) return emptyKappa(metricName);

  let doNum = 0;
  let deNum = 0;
  for (let c = 0; c < k; c++) {
    for (let l = c + 1; l < k; l++) {
      doNum += oMat[c]![l] ?? 0;
      deNum += (nc[c] ?? 0) * (nc[l] ?? 0);
    }
  }

  const alpha = deNum < 1e-15 ? 1.0 : 1.0 - (nTotal - 1.0) * (doNum / deNum);
  return {
    metricName,
    statistic: alpha,
    ciLower: alpha,
    ciUpper: alpha,
    observedAgreement: 1.0 - (2.0 * doNum) / nTotal,
    expectedAgreement: 1.0 - (2.0 * deNum) / (nTotal * (nTotal - 1.0)),
    zScore: 0,
    pValue: 1,
    nUnits: pairableUnits,
    nRaters: maxRaters,
    nCategories: k,
    interpretation: interpretKappa(alpha),
  };
}

// Lanczos approximation for ln(Gamma(z))
function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0]!;
  for (let i = 1; i < g + 2; i++) x += p[i]! / (zm + i);
  const t = zm + g + 0.5;
  return (
    0.5 * Math.log(2 * Math.PI) +
    (zm + 0.5) * Math.log(t) -
    t +
    Math.log(x)
  );
}

function logChoose(n: number, k: number): number {
  if (k < 0 || k > n) return -1e300;
  return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
}

function logHypergeom(x: number, r1: number, r2: number, c1: number, n: number): number {
  return logChoose(r1, x) + logChoose(r2, c1 - x) - logChoose(n, c1);
}

export function computeFisherExact(
  a: number,
  b: number,
  c: number,
  d: number
): FisherResult {
  const oddsRatio =
    b === 0 || c === 0 ? (a === 0 || d === 0 ? 1.0 : Infinity) : (a * d) / (b * c);
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;
  const c2 = b + d;
  const n = r1 + r2;

  let pValueTwoSided = 1.0;
  if (n > 0) {
    const xMin = Math.max(0, c1 - r2);
    const xMax = Math.min(r1, c1);
    const logPObs = logHypergeom(a, r1, r2, c1, n);
    const pObs = Math.exp(logPObs);
    const cutoff = logPObs + 1e-11;
    let totalP = 0;
    for (let x = xMin; x <= xMax; x++) {
      const lp = logHypergeom(x, r1, r2, c1, n);
      if (lp <= cutoff || Math.exp(lp) <= pObs * (1.0 + 1e-7)) {
        totalP += Math.exp(lp);
      }
    }
    pValueTwoSided = Math.max(0, Math.min(1, totalP));
  }

  let chi2Stat = 0;
  let chi2PValue = 1;
  if (n > 0 && r1 > 0 && r2 > 0 && c1 > 0 && c2 > 0) {
    const det = Math.abs(a * d - b * c);
    chi2Stat = (n * det * det) / (r1 * r2 * c1 * c2);
    chi2PValue = Math.max(0, Math.min(1, erfcApprox(Math.sqrt(chi2Stat / 2))));
  }

  const haA = a + 0.5;
  const haB = b + 0.5;
  const haC = c + 0.5;
  const haD = d + 0.5;
  const logOr = Math.log((haA * haD) / (haB * haC));
  const seOr = Math.sqrt(1 / haA + 1 / haB + 1 / haC + 1 / haD);

  return {
    a,
    b,
    c,
    d,
    oddsRatio,
    orCiLow: Math.exp(logOr - 1.959964 * seOr),
    orCiHigh: Math.exp(logOr + 1.959964 * seOr),
    pValueTwoSided,
    chi2Stat,
    chi2PValue,
  };
}

export function computeSaturationCurve(
  segments: QualSegment[]
): SaturationPoint[] {
  const docOrder: string[] = [];
  const docCodes = new Map<string, Set<string>>();

  for (const sp of segments) {
    const base = sp.docPath ? sp.docPath.split("/").pop() || sp.docPath : "Document 1";
    let cset = docCodes.get(base);
    if (!cset) {
      cset = new Set<string>();
      docCodes.set(base, cset);
      docOrder.push(base);
    }
    if (sp.codeId) cset.add(sp.codeId);
  }

  const seenGlobal = new Set<string>();
  return docOrder.map((docName, idx) => {
    const dset = docCodes.get(docName)!;
    let newlyAdded = 0;
    for (const cid of dset) {
      if (!seenGlobal.has(cid)) {
        seenGlobal.add(cid);
        newlyAdded++;
      }
    }
    return {
      docIndex: idx + 1,
      docName,
      uniqueCodesInDoc: dset.size,
      newCodesAdded: newlyAdded,
      cumulativeUniqueCodes: seenGlobal.size,
    };
  });
}

export function computeQualBiostats(segments: QualSegment[]): QualBiostatReport {
  const codeSet = new Set<string>();
  const coderSet = new Set<string>();
  const docSet = new Set<string>();
  const codeFrequencies: Record<string, number> = {};

  // Pair units across coders for IRR
  const unitMap = new Map<string, Map<string, string>>();
  const unitKeys: string[] = [];
  const coderLineOcc = new Map<string, number>();

  // Sampling units for co-occurrence
  const coocUnits = new Map<string, Set<string>>();

  for (const sp of segments) {
    if (sp.docPath) docSet.add(sp.docPath);
    if (sp.codeId) {
      codeSet.add(sp.codeId);
      codeFrequencies[sp.codeId] = (codeFrequencies[sp.codeId] ?? 0) + 1;
      const coocKey = sp.entityId
        ? `${sp.docPath}::${sp.entityId}`
        : `${sp.docPath}::blk${Math.floor(sp.lineStart / 6)}`;
      let uset = coocUnits.get(coocKey);
      if (!uset) {
        uset = new Set<string>();
        coocUnits.set(coocKey, uset);
      }
      uset.add(sp.codeId);
    }
    if (sp.coderId && sp.codeId) {
      coderSet.add(sp.coderId);
      const occKey = `${sp.coderId}|${sp.docPath}:${sp.lineStart}`;
      const occ = coderLineOcc.get(occKey) ?? 0;
      coderLineOcc.set(occKey, occ + 1);
      const ukey =
        occ === 0
          ? `${sp.docPath}:${sp.lineStart}`
          : `${sp.docPath}:${sp.lineStart}#${occ}`;
      let rmap = unitMap.get(ukey);
      if (!rmap) {
        rmap = new Map<string, string>();
        unitMap.set(ukey, rmap);
        unitKeys.push(ukey);
      }
      rmap.set(sp.coderId, sp.codeId);
    }
  }

  const coders = [...coderSet].sort();
  const codeIds = [...codeSet].sort();

  let cohensKappa = emptyKappa("Cohen's Kappa", "Requires >= 2 coders");
  let fleissKappa = emptyKappa("Fleiss' Kappa", "Requires >= 2 coders");
  let krippendorffAlpha = emptyKappa(
    "Krippendorff's Alpha (Nominal)",
    "Requires >= 2 coders"
  );

  if (coders.length >= 2 && unitKeys.length > 0) {
    // Pick coder pair with largest overlap for Cohen's Kappa
    let cA = coders[0]!;
    let cB = coders[1]!;
    let bestOverlap = -1;
    for (let i = 0; i < coders.length; i++) {
      for (let j = i + 1; j < coders.length; j++) {
        let overlap = 0;
        for (const ukey of unitKeys) {
          const rm = unitMap.get(ukey)!;
          if (rm.has(coders[i]!) && rm.has(coders[j]!)) overlap++;
        }
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          cA = coders[i]!;
          cB = coders[j]!;
        }
      }
    }
    const rA: string[] = [];
    const rB: string[] = [];
    for (const ukey of unitKeys) {
      const rm = unitMap.get(ukey)!;
      if (rm.has(cA) && rm.has(cB)) {
        rA.push(rm.get(cA)!);
        rB.push(rm.get(cB)!);
      }
    }
    cohensKappa = computeCohensKappa(rA, rB);

    // Krippendorff's Alpha across all coders & units
    const kUnits = unitKeys.map((ukey) => {
      const rm = unitMap.get(ukey)!;
      return coders.map((c) => rm.get(c) ?? null);
    });
    krippendorffAlpha = computeKrippendorffAlpha(kUnits);

    // Fleiss' Kappa on complete multi-rater units
    const completeUnits = unitKeys.filter(
      (u) => unitMap.get(u)!.size === coders.length
    );
    if (completeUnits.length > 0 && codeIds.length > 0) {
      const codeIdx = new Map<string, number>();
      codeIds.forEach((cid, idx) => codeIdx.set(cid, idx));
      const counts = completeUnits.map((u) => {
        const row = new Array<number>(codeIds.length).fill(0);
        for (const cid of unitMap.get(u)!.values()) {
          const ci = codeIdx.get(cid);
          if (ci !== undefined) row[ci] = (row[ci] ?? 0) + 1;
        }
        return row;
      });
      fleissKappa = computeFleissKappa(counts);
    } else {
      fleissKappa = emptyKappa("Fleiss' Kappa", "No complete multi-rater units");
    }
  }

  // N x N co-occurrence & Fisher enrichment + Benjamini-Hochberg FDR
  const k = codeIds.length;
  const cooccurrenceMatrix: number[][] = Array.from({ length: k }, () =>
    new Array<number>(k).fill(0)
  );
  const enrichments: FisherResult[] = [];
  const nCoocUnits = coocUnits.size;

  for (let i = 0; i < k; i++) {
    for (let j = i; j < k; j++) {
      let a = 0;
      let b = 0;
      let c = 0;
      let d = 0;
      const ci = codeIds[i]!;
      const cj = codeIds[j]!;
      for (const uset of coocUnits.values()) {
        const hasI = uset.has(ci);
        const hasJ = uset.has(cj);
        if (hasI && hasJ) a++;
        else if (hasI && !hasJ) b++;
        else if (!hasI && hasJ) c++;
        else d++;
      }
      cooccurrenceMatrix[i]![j] = a;
      cooccurrenceMatrix[j]![i] = a;
      if (i < j && nCoocUnits >= 2) {
        const f = computeFisherExact(a, b, c, d);
        enrichments.push({ ...f, codeA: ci, codeB: cj });
      }
    }
  }

  enrichments.sort((x, y) => x.pValueTwoSided - y.pValueTwoSided);
  const mTests = enrichments.length;
  if (mTests > 0) {
    let minQ = 1.0;
    for (let r = mTests - 1; r >= 0; r--) {
      const rawQ = (enrichments[r]!.pValueTwoSided * mTests) / (r + 1);
      minQ = Math.min(minQ, Math.min(1.0, rawQ));
      enrichments[r]!.qValueBh = minQ;
    }
  }

  return {
    totalSegments: segments.length,
    uniqueCodes: codeIds.length,
    uniqueCoders: coders.length,
    uniqueDocuments: docSet.size,
    cohensKappa,
    fleissKappa,
    krippendorffAlpha,
    codeIds,
    cooccurrenceMatrix,
    enrichments,
    saturationCurve: computeSaturationCurve(segments),
    codeFrequencies,
  };
}

// ============================================================================
// Network Builder + CX2 & GraphML Serializers (faithful port of NetworkBuilder / NetworkSerializers)
// ============================================================================

export function buildQualNetwork(
  codes: QualCode[],
  segments: QualSegment[],
  mode: "cooccurrence" | "bipartite" = "cooccurrence"
): QualGraph {
  const nodes: QualGraphNode[] = [];
  const edges: QualGraphEdge[] = [];
  const nodeById = new Map<string, QualGraphNode>();
  const edgeByKey = new Map<string, QualGraphEdge>();
  const codeById = new Map<string, QualCode>();
  for (const c of codes) codeById.set(c.id, c);

  const ensureNode = (
    id: string,
    label: string,
    nodeType: QualGraphNode["nodeType"],
    colorHex = "#88C0D0",
    domainCat = "general",
    initGround = 0
  ): QualGraphNode => {
    const existing = nodeById.get(id);
    if (existing) return existing;
    const n: QualGraphNode = {
      intId: nodes.length + 1,
      id,
      label: label || id,
      nodeType,
      domainCategory: domainCat,
      colorHex: colorHex || "#88C0D0",
      groundedness: initGround,
      density: 0,
      sdvVerified: true,
      x: 0,
      y: 0,
    };
    nodes.push(n);
    nodeById.set(id, n);
    return n;
  };

  const addOrAccumEdge = (
    srcId: string,
    dstId: string,
    interaction: string,
    weight = 1.0,
    spanId?: string | null
  ) => {
    const src = nodeById.get(srcId);
    const dst = nodeById.get(dstId);
    if (!src || !dst || srcId === dstId) return;
    const key = `${srcId}\t${dstId}\t${interaction}`;
    const existing = edgeByKey.get(key);
    if (existing) {
      existing.weight += weight;
      return;
    }
    const edge: QualGraphEdge = {
      intId: edges.length + 1,
      id: `e-${edges.length + 1}`,
      sourceInt: src.intId,
      targetInt: dst.intId,
      sourceId: srcId,
      targetId: dstId,
      interaction,
      weight,
      evidenceSpanId: spanId ?? null,
    };
    edges.push(edge);
    edgeByKey.set(key, edge);
    src.density++;
    dst.density++;
  };

  const docBlockCodes = new Map<string, string[]>();

  for (const sp of segments) {
    if (!sp.codeId) continue;
    const cdef = codeById.get(sp.codeId);
    const codeNode = ensureNode(
      sp.codeId,
      cdef?.label ?? sp.codeId,
      "code",
      cdef?.color ?? "#88C0D0",
      sp.domain || "general",
      0
    );
    codeNode.groundedness++;

    if (mode === "bipartite") {
      if (sp.entityId) {
        const entNode = ensureNode(
          sp.entityId,
          sp.entityId,
          "entity",
          "#A3BE8C",
          sp.domain || "general",
          0
        );
        entNode.groundedness++;
        addOrAccumEdge(sp.entityId, sp.codeId, "tagged_with", 1.0, sp.id);
      }
      if (sp.docPath) {
        const docBase = sp.docPath.split("/").pop() || sp.docPath;
        const docId = `doc:${sp.docPath}`;
        const docNode = ensureNode(
          docId,
          docBase,
          "document",
          "#EBCB8B",
          sp.domain || "general",
          0
        );
        docNode.groundedness++;
        addOrAccumEdge(sp.codeId, docId, "appears_in", 1.0, sp.id);
      }
    }

    const ukey = `${sp.docPath}::${Math.floor(sp.lineStart / 6)}`;
    let ulist = docBlockCodes.get(ukey);
    if (!ulist) {
      ulist = [];
      docBlockCodes.set(ukey, ulist);
    }
    if (!ulist.includes(sp.codeId)) ulist.push(sp.codeId);
  }

  for (const ulist of docBlockCodes.values()) {
    for (let i = 0; i < ulist.length; i++) {
      for (let j = i + 1; j < ulist.length; j++) {
        const a = ulist[i]!;
        const b = ulist[j]!;
        if (a < b) addOrAccumEdge(a, b, "co_occurs", 1.0, null);
        else addOrAccumEdge(b, a, "co_occurs", 1.0, null);
      }
    }
  }

  // Deterministic circular layout
  const cx = 380;
  const cy = 240;
  const radius = 170;
  for (let i = 0; i < nodes.length; i++) {
    const angle = (2 * Math.PI * i) / Math.max(1, nodes.length);
    nodes[i]!.x = Number((cx + radius * Math.cos(angle)).toFixed(2));
    nodes[i]!.y = Number((cy + radius * Math.sin(angle)).toFixed(2));
  }

  return {
    name: "Imladris Qualitative Network",
    domain: segments[0]?.domain ?? "general",
    nodes,
    edges,
  };
}

export function serializeToCx2(graph: QualGraph, name?: string): string {
  const netName = name ?? graph.name;
  const aspects = [
    { CXVersion: "2.0", hasFragments: false },
    {
      attributeDeclarations: [
        {
          networkAttributes: {
            name: { d: "string" },
            domain: { d: "string" },
          },
          nodes: {
            name: { d: "string" },
            label: { d: "string" },
            node_type: { d: "string" },
            domain_category: { d: "string" },
            color: { d: "string" },
            groundedness: { d: "integer" },
            density: { d: "integer" },
            sdv_verified: { d: "boolean" },
          },
          edges: {
            interaction: { d: "string" },
            weight: { d: "double" },
            evidence_span_id: { d: "string" },
          },
        },
      ],
    },
    { networkAttributes: [{ name: netName, domain: graph.domain }] },
    {
      nodes: graph.nodes.map((n) => ({
        id: n.intId,
        x: n.x,
        y: n.y,
        v: {
          name: n.id,
          label: n.label,
          node_type: n.nodeType,
          domain_category: n.domainCategory,
          color: n.colorHex,
          groundedness: n.groundedness,
          density: n.density,
          sdv_verified: n.sdvVerified,
        },
      })),
    },
    {
      edges: graph.edges.map((e) => ({
        id: e.intId,
        s: e.sourceInt,
        t: e.targetInt,
        v: {
          interaction: e.interaction,
          weight: e.weight,
          ...(e.evidenceSpanId ? { evidence_span_id: e.evidenceSpanId } : {}),
        },
      })),
    },
    { status: [{ error: "", success: true }] },
  ];
  return JSON.stringify(aspects, null, 2);
}

export function parseFromCx2(cx2Json: string): QualGraph {
  const parsed = JSON.parse(cx2Json) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("CX2 root must be a JSON array of aspects.");
  }
  const graph: QualGraph = {
    name: "Imladris Qualitative Network",
    domain: "general",
    nodes: [],
    edges: [],
  };
  const intToNode = new Map<number, QualGraphNode>();

  for (const aspect of parsed) {
    if (!aspect || typeof aspect !== "object") continue;
    const obj = aspect as Record<string, unknown>;
    if (Array.isArray(obj.networkAttributes) && obj.networkAttributes.length > 0) {
      const na = obj.networkAttributes[0] as Record<string, unknown>;
      if (typeof na.name === "string") graph.name = na.name;
      if (typeof na.domain === "string") graph.domain = na.domain;
    }
    if (Array.isArray(obj.nodes)) {
      for (let j = 0; j < obj.nodes.length; j++) {
        const no = obj.nodes[j] as Record<string, unknown>;
        const iid = typeof no.id === "number" ? no.id : j + 1;
        const v = (no.v && typeof no.v === "object" ? no.v : {}) as Record<
          string,
          unknown
        >;
        const node: QualGraphNode = {
          intId: iid,
          id: typeof v.name === "string" ? v.name : `n-${iid}`,
          label: typeof v.label === "string" ? v.label : typeof v.name === "string" ? v.name : `n-${iid}`,
          nodeType:
            v.node_type === "entity" || v.node_type === "document"
              ? v.node_type
              : "code",
          domainCategory:
            typeof v.domain_category === "string" ? v.domain_category : "general",
          colorHex: typeof v.color === "string" ? v.color : "#88C0D0",
          groundedness: typeof v.groundedness === "number" ? v.groundedness : 1,
          density: typeof v.density === "number" ? v.density : 0,
          sdvVerified: typeof v.sdv_verified === "boolean" ? v.sdv_verified : true,
          x: typeof no.x === "number" ? no.x : 0,
          y: typeof no.y === "number" ? no.y : 0,
        };
        graph.nodes.push(node);
        intToNode.set(iid, node);
      }
    }
  }

  for (const aspect of parsed) {
    if (!aspect || typeof aspect !== "object") continue;
    const obj = aspect as Record<string, unknown>;
    if (!Array.isArray(obj.edges)) continue;
    for (let j = 0; j < obj.edges.length; j++) {
      const eo = obj.edges[j] as Record<string, unknown>;
      const sInt = Number(eo.s);
      const tInt = Number(eo.t);
      const src = intToNode.get(sInt);
      const dst = intToNode.get(tInt);
      if (!src || !dst) continue;
      const v = (eo.v && typeof eo.v === "object" ? eo.v : {}) as Record<
        string,
        unknown
      >;
      graph.edges.push({
        intId: typeof eo.id === "number" ? eo.id : graph.edges.length + 1,
        id: `e-${graph.edges.length + 1}`,
        sourceInt: sInt,
        targetInt: tInt,
        sourceId: src.id,
        targetId: dst.id,
        interaction:
          typeof v.interaction === "string" ? v.interaction : "co_occurs",
        weight: typeof v.weight === "number" ? v.weight : 1.0,
        evidenceSpanId:
          typeof v.evidence_span_id === "string" ? v.evidence_span_id : null,
      });
    }
  }

  return graph;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#10;|&#x0A;|&#x0a;/g, "\n")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function serializeToGraphML(graph: QualGraph): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<graphml xmlns="http://graphml.graphdrawing.org/xmlns">',
    '  <key id="g_domain" for="graph" attr.name="domain" attr.type="string"/>',
    '  <key id="d_label" for="node" attr.name="label" attr.type="string"/>',
    '  <key id="d_type" for="node" attr.name="node_type" attr.type="string"/>',
    '  <key id="d_domain" for="node" attr.name="domain_category" attr.type="string"/>',
    '  <key id="d_color" for="node" attr.name="color" attr.type="string"/>',
    '  <key id="d_grounded" for="node" attr.name="groundedness" attr.type="int"/>',
    '  <key id="d_density" for="node" attr.name="density" attr.type="int"/>',
    '  <key id="d_sdv" for="node" attr.name="sdv_verified" attr.type="boolean"/>',
    '  <key id="d_x" for="node" attr.name="x" attr.type="double"/>',
    '  <key id="d_y" for="node" attr.name="y" attr.type="double"/>',
    '  <key id="e_inter" for="edge" attr.name="interaction" attr.type="string"/>',
    '  <key id="e_weight" for="edge" attr.name="weight" attr.type="double"/>',
    '  <key id="e_span" for="edge" attr.name="evidence_span_id" attr.type="string"/>',
    `  <graph id="${escapeXml(graph.name)}" edgedefault="directed">`,
    `    <data key="g_domain">${escapeXml(graph.domain)}</data>`,
  ];

  for (const n of graph.nodes) {
    lines.push(`    <node id="${escapeXml(n.id)}">`);
    lines.push(`      <data key="d_label">${escapeXml(n.label)}</data>`);
    lines.push(`      <data key="d_type">${escapeXml(n.nodeType)}</data>`);
    lines.push(`      <data key="d_domain">${escapeXml(n.domainCategory)}</data>`);
    lines.push(`      <data key="d_color">${escapeXml(n.colorHex)}</data>`);
    lines.push(`      <data key="d_grounded">${n.groundedness}</data>`);
    lines.push(`      <data key="d_density">${n.density}</data>`);
    lines.push(`      <data key="d_sdv">${n.sdvVerified ? "true" : "false"}</data>`);
    lines.push(`      <data key="d_x">${n.x.toFixed(4)}</data>`);
    lines.push(`      <data key="d_y">${n.y.toFixed(4)}</data>`);
    lines.push("    </node>");
  }

  for (const e of graph.edges) {
    lines.push(
      `    <edge id="${escapeXml(e.id)}" source="${escapeXml(e.sourceId)}" target="${escapeXml(e.targetId)}">`
    );
    lines.push(`      <data key="e_inter">${escapeXml(e.interaction)}</data>`);
    lines.push(`      <data key="e_weight">${e.weight.toFixed(4)}</data>`);
    if (e.evidenceSpanId) {
      lines.push(`      <data key="e_span">${escapeXml(e.evidenceSpanId)}</data>`);
    }
    lines.push("    </edge>");
  }

  lines.push("  </graph>", "</graphml>", "");
  return lines.join("\n");
}

export function parseFromGraphML(xmlText: string): QualGraph {
  if (!xmlText.includes("<graphml")) {
    throw new Error("Invalid GraphML document: missing <graphml> root.");
  }
  const graph: QualGraph = {
    name: "Imladris Qualitative Network",
    domain: "general",
    nodes: [],
    edges: [],
  };
  const nodeById = new Map<string, QualGraphNode>();

  const gIdMatch = /<graph\b[^>]*\bid=["']([^"']+)["']/.exec(xmlText);
  if (gIdMatch) graph.name = unescapeXml(gIdMatch[1]!);
  const gDomMatch = /<data\s+key=["']g_domain["']>([\s\S]*?)<\/data>/.exec(xmlText);
  if (gDomMatch) graph.domain = unescapeXml(gDomMatch[1]!.trim());

  const ensureNode = (id: string): QualGraphNode => {
    const existing = nodeById.get(id);
    if (existing) return existing;
    const nd: QualGraphNode = {
      intId: graph.nodes.length + 1,
      id,
      label: id,
      nodeType: "code",
      domainCategory: "general",
      colorHex: "#88C0D0",
      groundedness: 1,
      density: 0,
      sdvVerified: true,
      x: 0,
      y: 0,
    };
    graph.nodes.push(nd);
    nodeById.set(id, nd);
    return nd;
  };

  for (const m of xmlText.matchAll(/<node\b([^>]*?)(?:\/>|>([\s\S]*?)<\/node>)/g)) {
    const attrs = m[1] ?? "";
    const body = m[2] ?? "";
    const idM = /\bid=["']([^"']+)["']/.exec(attrs);
    if (!idM) continue;
    const nd = ensureNode(unescapeXml(idM[1]!));
    for (const dm of body.matchAll(/<data\s+key=["']([^"']+)["']>([\s\S]*?)<\/data>/g)) {
      const k = dm[1]!;
      const v = unescapeXml(dm[2]!.trim());
      if (k === "d_label") nd.label = v;
      else if (k === "d_type" && (v === "code" || v === "entity" || v === "document")) nd.nodeType = v;
      else if (k === "d_domain") nd.domainCategory = v;
      else if (k === "d_color") nd.colorHex = v;
      else if (k === "d_grounded") nd.groundedness = Number.parseInt(v, 10) || 1;
      else if (k === "d_density") nd.density = Number.parseInt(v, 10) || 0;
      else if (k === "d_sdv") nd.sdvVerified = v === "true" || v === "1";
      else if (k === "d_x") nd.x = Number.parseFloat(v) || 0;
      else if (k === "d_y") nd.y = Number.parseFloat(v) || 0;
    }
  }

  for (const m of xmlText.matchAll(/<edge\b([^>]*?)(?:\/>|>([\s\S]*?)<\/edge>)/g)) {
    const attrs = m[1] ?? "";
    const body = m[2] ?? "";
    const idM = /\bid=["']([^"']+)["']/.exec(attrs);
    const srcM = /\bsource=["']([^"']+)["']/.exec(attrs);
    const dstM = /\btarget=["']([^"']+)["']/.exec(attrs);
    if (!srcM || !dstM) continue;
    const srcId = unescapeXml(srcM[1]!);
    const dstId = unescapeXml(dstM[1]!);
    const sn = ensureNode(srcId);
    const tn = ensureNode(dstId);
    const edge: QualGraphEdge = {
      intId: graph.edges.length + 1,
      id: idM ? unescapeXml(idM[1]!) : `e-${graph.edges.length + 1}`,
      sourceInt: sn.intId,
      targetInt: tn.intId,
      sourceId: srcId,
      targetId: dstId,
      interaction: "co_occurs",
      weight: 1.0,
      evidenceSpanId: null,
    };
    for (const dm of body.matchAll(/<data\s+key=["']([^"']+)["']>([\s\S]*?)<\/data>/g)) {
      const k = dm[1]!;
      const v = unescapeXml(dm[2]!.trim());
      if (k === "e_inter") edge.interaction = v;
      else if (k === "e_weight") edge.weight = Number.parseFloat(v) || 1.0;
      else if (k === "e_span") edge.evidenceSpanId = v || null;
    }
    graph.edges.push(edge);
  }

  return graph;
}

function csvEscape(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportEvidenceMatrix(
  segments: QualSegment[],
  format: "json" | "csv" | "tsv" | "qmd" = "csv"
): string {
  const rows: QualEvidenceRow[] = segments.map((s) => ({
    spanId: s.id,
    docPath: s.docPath,
    lineStart: s.lineStart,
    lineEnd: s.lineEnd,
    codeId: s.codeId,
    coderId: s.coderId,
    domain: s.domain,
    valence: s.valence ?? "",
    entityId: s.entityId ?? "",
    excerpt: s.excerpt,
    sdvHash: s.sdvHash,
  }));

  if (format === "json") {
    return JSON.stringify(rows, null, 2);
  }

  const headers = [
    "span_id",
    "doc_path",
    "line_start",
    "line_end",
    "code_id",
    "coder_id",
    "domain",
    "valence",
    "entity_id",
    "excerpt",
    "sdv_hash",
  ];

  if (format === "csv" || format === "tsv") {
    const sep = format === "tsv" ? "\t" : ",";
    const encode =
      format === "tsv"
        ? (v: string) => v.replace(/[\t\r\n]/g, " ")
        : csvEscape;
    const lines = [headers.join(sep)];
    for (const r of rows) {
      lines.push(
        [
          r.spanId,
          r.docPath,
          String(r.lineStart),
          String(r.lineEnd),
          r.codeId,
          r.coderId,
          r.domain,
          r.valence,
          r.entityId,
          r.excerpt,
          r.sdvHash,
        ]
          .map(encode)
          .join(sep)
      );
    }
    return lines.join("\n") + "\n";
  }

  // Quarto Markdown table
  const lines = [
    "### Qualitative Evidence Matrix",
    "",
    "| Span ID | Document | Lines | Code | Coder | Excerpt | SDV Hash |",
    "| :--- | :--- | :---: | :--- | :--- | :--- | :--- |",
  ];
  for (const r of rows) {
    const cleanExcerpt = r.excerpt.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    lines.push(
      `| \`${r.spanId}\` | ${r.docPath} | L${r.lineStart}-${r.lineEnd} | **${r.codeId}** | ${r.coderId} | ${cleanExcerpt} | \`${r.sdvHash.slice(0, 12)}\` |`
    );
  }
  return lines.join("\n") + "\n";
}
