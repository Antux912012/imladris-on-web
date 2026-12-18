// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface RtfRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  fontFamily: string;
  fontSizePt: number;
  fgColor?: string;
  bgColor?: string;
}

export interface RtfParagraph {
  align: "left" | "center" | "right" | "justify";
  runs: RtfRun[];
}

export interface RtfDocument {
  paragraphs: RtfParagraph[];
}

interface RtfState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  fontIdx: number;
  fontSizeHp: number;
  fgColor: number;
  bgColor: number;
  align: "left" | "center" | "right" | "justify";
  ucSkip: number;
  skipGroup: boolean;
}

const IGNORED_DESTINATIONS = new Set([
  "fonttbl",
  "colortbl",
  "stylesheet",
  "info",
  "header",
  "footer",
  "headerl",
  "headerr",
  "headerf",
  "footerl",
  "footerr",
  "footerf",
  "pict",
  "object",
  "fldinst",
  "listtable",
  "listoverridetable",
  "revtbl",
  "rsidtbl",
  "generator",
  "themedata",
  "colorschememapping",
  "latentstyles",
  "datastore",
  "xmlnstbl",
]);

const CP1252_EXTRA: Record<number, string> = {
  0x80: "€",
  0x82: "‚",
  0x83: "ƒ",
  0x84: "„",
  0x85: "…",
  0x86: "†",
  0x87: "‡",
  0x88: "ˆ",
  0x89: "‰",
  0x8a: "Š",
  0x8b: "‹",
  0x8c: "Œ",
  0x8e: "Ž",
  0x91: "‘",
  0x92: "’",
  0x93: "“",
  0x94: "”",
  0x95: "•",
  0x96: "–",
  0x97: "—",
  0x98: "˜",
  0x99: "™",
  0x9a: "š",
  0x9b: "›",
  0x9c: "œ",
  0x9e: "ž",
  0x9f: "Ÿ",
};

function decodeCp1252Byte(b: number): string {
  if (b >= 0x20 && b <= 0x7e) return String.fromCharCode(b);
  if (CP1252_EXTRA[b] !== undefined) return CP1252_EXTRA[b]!;
  if (b >= 0xa0 && b <= 0xff) return String.fromCharCode(b);
  return "";
}

function findMatchingBrace(s: string, openPos: number): number {
  let depth = 0;
  for (let i = openPos; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === "\\" && i + 1 < s.length) {
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return s.length - 1;
}

function parseFontTable(raw: string, fonttbl: Map<number, string>): void {
  const rx = /\\f(\d+)[^;{}]*?\s+([^;{}]+);/g;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(raw)) !== null) {
    const idx = Number.parseInt(match[1]!, 10);
    let fname = (match[2] ?? "").trim();
    if (fname.endsWith("\\*")) fname = fname.slice(0, -2).trim();
    if (fname) fonttbl.set(idx, fname);
  }
}

function parseColorTable(raw: string, colortbl: Array<string | undefined>): void {
  colortbl.length = 0;
  const start = raw.indexOf("\\colortbl");
  let body = start >= 0 ? raw.slice(start + 9) : raw;
  if (body.endsWith("}")) body = body.slice(0, -1);
  for (const rawEntry of body.split(";")) {
    const entry = rawEntry.trim();
    if (!entry) {
      colortbl.push(undefined);
      continue;
    }
    const r = /\\red(\d+)/.exec(entry);
    const g = /\\green(\d+)/.exec(entry);
    const b = /\\blue(\d+)/.exec(entry);
    if (r || g || b) {
      const rv = Math.max(0, Math.min(255, Number.parseInt(r?.[1] ?? "0", 10)));
      const gv = Math.max(0, Math.min(255, Number.parseInt(g?.[1] ?? "0", 10)));
      const bv = Math.max(0, Math.min(255, Number.parseInt(b?.[1] ?? "0", 10)));
      const hex = `#${rv.toString(16).padStart(2, "0")}${gv.toString(16).padStart(2, "0")}${bv.toString(16).padStart(2, "0")}`;
      colortbl.push(hex);
    } else {
      colortbl.push(undefined);
    }
  }
}

interface InternalSpan extends RtfRun {
  align: "left" | "center" | "right" | "justify";
}

function makeSpan(
  text: string,
  st: RtfState,
  fonttbl: Map<number, string>,
  colortbl: Array<string | undefined>
): InternalSpan {
  let pt = st.fontSizeHp > 0 ? Math.floor(st.fontSizeHp / 2) : 12;
  if (pt < 6) pt = 12;
  return {
    text,
    bold: st.bold,
    italic: st.italic,
    underline: st.underline,
    strike: st.strike,
    fontFamily: fonttbl.get(st.fontIdx) ?? "Sans",
    fontSizePt: pt,
    fgColor: st.fgColor > 0 ? colortbl[st.fgColor] : undefined,
    bgColor: st.bgColor > 0 ? colortbl[st.bgColor] : undefined,
    align: st.align,
  };
}

function parseRtfSpans(rtfText: string): InternalSpan[] {
  const spans: InternalSpan[] = [];
  const fonttbl = new Map<number, string>();
  const colortbl: Array<string | undefined> = [undefined];

  const defaultState = (): RtfState => ({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    fontIdx: 0,
    fontSizeHp: 24,
    fgColor: 0,
    bgColor: 0,
    align: "left",
    ucSkip: 1,
    skipGroup: false,
  });

  if (!rtfText.trim().startsWith("{\\rtf")) {
    spans.push(makeSpan(rtfText, defaultState(), fonttbl, colortbl));
    return spans;
  }

  const stack: RtfState[] = [];
  let state = defaultState();
  let buf = "";
  let skipChars = 0;
  const len = rtfText.length;
  let i = 0;

  while (i < len) {
    const c = rtfText[i]!;
    if (c === "{") {
      if (buf && !state.skipGroup) {
        spans.push(makeSpan(buf, state, fonttbl, colortbl));
        buf = "";
      }
      stack.push({ ...state });
      if (i + 1 < len && rtfText[i + 1] === "\\") {
        if (i + 2 < len && rtfText[i + 2] === "*") {
          state.skipGroup = true;
        } else if (rtfText.startsWith("\\fonttbl", i + 1)) {
          const endB = findMatchingBrace(rtfText, i);
          parseFontTable(rtfText.slice(i, endB + 1), fonttbl);
          state = stack.pop() ?? state;
          i = endB + 1;
          continue;
        } else if (rtfText.startsWith("\\colortbl", i + 1)) {
          const endB = findMatchingBrace(rtfText, i);
          parseColorTable(rtfText.slice(i, endB + 1), colortbl);
          state = stack.pop() ?? state;
          i = endB + 1;
          continue;
        }
      }
      i++;
      continue;
    }

    if (c === "}") {
      if (buf && !state.skipGroup) {
        spans.push(makeSpan(buf, state, fonttbl, colortbl));
        buf = "";
      }
      state = stack.pop() ?? state;
      i++;
      continue;
    }

    if (c === "\r" || c === "\n") {
      i++;
      continue;
    }

    if (c === "\\") {
      i++;
      if (i >= len) break;
      const esc = rtfText[i]!;
      if (esc === "\\" || esc === "{" || esc === "}") {
        if (!state.skipGroup) {
          if (skipChars > 0) skipChars--;
          else buf += esc;
        }
        i++;
        continue;
      }
      if (esc === "~") {
        if (!state.skipGroup) buf += "\u00A0";
        i++;
        continue;
      }
      if (esc === "_") {
        if (!state.skipGroup) buf += "-";
        i++;
        continue;
      }
      if (esc === "-" || esc === "*") {
        i++;
        continue;
      }
      if (esc === "\n" || esc === "\r") {
        if (!state.skipGroup) buf += "\n";
        i++;
        continue;
      }
      if (esc === "'") {
        if (i + 2 < len) {
          const hex = rtfText.slice(i + 1, i + 3);
          const byteVal = Number.parseInt(hex, 16);
          if (!Number.isNaN(byteVal)) {
            if (!state.skipGroup) {
              if (skipChars > 0) skipChars--;
              else buf += decodeCp1252Byte(byteVal);
            }
            i += 3;
            continue;
          }
        }
        i++;
        continue;
      }

      const wordStart = i;
      while (i < len && /[A-Za-z]/.test(rtfText[i]!)) i++;
      const word = rtfText.slice(wordStart, i);
      let hasParam = false;
      let param = 0;
      if (i < len && (rtfText[i] === "-" || /[0-9]/.test(rtfText[i]!))) {
        hasParam = true;
        const numStart = i;
        if (rtfText[i] === "-") i++;
        while (i < len && /[0-9]/.test(rtfText[i]!)) i++;
        param = Number.parseInt(rtfText.slice(numStart, i), 10) || 0;
      }
      if (i < len && rtfText[i] === " ") i++;

      if (IGNORED_DESTINATIONS.has(word)) {
        state.skipGroup = true;
        continue;
      }
      if (state.skipGroup) continue;

      const stateChanging =
        word === "b" ||
        word === "i" ||
        word === "ul" ||
        word === "ulnone" ||
        word === "ul0" ||
        word === "strike" ||
        word === "f" ||
        word === "fs" ||
        word === "cf" ||
        word === "cb" ||
        word === "highlight" ||
        word === "pard" ||
        word === "plain" ||
        word === "ql" ||
        word === "qc" ||
        word === "qr" ||
        word === "qj";

      if (stateChanging && buf) {
        spans.push(makeSpan(buf, state, fonttbl, colortbl));
        buf = "";
      }

      switch (word) {
        case "par":
        case "line":
          buf += "\n";
          break;
        case "tab":
          buf += "\t";
          break;
        case "bullet":
          buf += "•";
          break;
        case "endash":
          buf += "–";
          break;
        case "emdash":
          buf += "—";
          break;
        case "lquote":
          buf += "‘";
          break;
        case "rquote":
          buf += "’";
          break;
        case "ldblquote":
          buf += "“";
          break;
        case "rdblquote":
          buf += "”";
          break;
        case "uc":
          state.ucSkip = hasParam ? Math.max(0, Math.min(8, param)) : 1;
          break;
        case "u":
          if (hasParam) {
            const code = param < 0 ? 65536 + param : param;
            if (code > 0) buf += String.fromCharCode(code);
            skipChars = state.ucSkip;
          }
          break;
        case "b":
          state.bold = !hasParam || param !== 0;
          break;
        case "i":
          state.italic = !hasParam || param !== 0;
          break;
        case "ul":
          state.underline = !hasParam || param !== 0;
          break;
        case "ulnone":
        case "ul0":
          state.underline = false;
          break;
        case "strike":
          state.strike = !hasParam || param !== 0;
          break;
        case "f":
          if (hasParam) state.fontIdx = param;
          break;
        case "fs":
          if (hasParam && param > 0) state.fontSizeHp = param;
          break;
        case "cf":
          if (hasParam) state.fgColor = param;
          break;
        case "cb":
        case "highlight":
          if (hasParam) state.bgColor = param;
          break;
        case "ql":
        case "pard":
          state.align = "left";
          break;
        case "qc":
          state.align = "center";
          break;
        case "qr":
          state.align = "right";
          break;
        case "qj":
          state.align = "justify";
          break;
        case "plain":
          state.bold = false;
          state.italic = false;
          state.underline = false;
          state.strike = false;
          state.fgColor = 0;
          state.bgColor = 0;
          state.fontSizeHp = 24;
          break;
      }
      continue;
    }

    if (!state.skipGroup) {
      if (skipChars > 0) {
        skipChars--;
      } else {
        buf += c;
      }
    }
    i++;
  }

  if (buf && !state.skipGroup) {
    spans.push(makeSpan(buf, state, fonttbl, colortbl));
  }

  // Strip a single trailing newline if RTF ended with \par}
  if (spans.length > 0) {
    const last = spans[spans.length - 1]!;
    if (last.text === "\n") {
      spans.pop();
    } else if (last.text.endsWith("\n")) {
      last.text = last.text.slice(0, -1);
    }
  }
  return spans;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unescapeHtml(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function parseRtfDocument(rtf: string): RtfDocument {
  const spans = parseRtfSpans(rtf);
  const paragraphs: RtfParagraph[] = [];
  let curRuns: RtfRun[] = [];
  let curAlign: RtfParagraph["align"] = "left";

  for (const sp of spans) {
    const lines = sp.text.split("\n");
    for (let li = 0; li < lines.length; li++) {
      if (curRuns.length === 0) curAlign = sp.align;
      const seg = lines[li]!;
      if (seg.length > 0) {
        curRuns.push({
          text: seg,
          bold: sp.bold,
          italic: sp.italic,
          underline: sp.underline,
          strike: sp.strike,
          fontFamily: sp.fontFamily,
          fontSizePt: sp.fontSizePt,
          ...(sp.fgColor ? { fgColor: sp.fgColor } : {}),
          ...(sp.bgColor ? { bgColor: sp.bgColor } : {}),
        });
      }
      if (li < lines.length - 1) {
        paragraphs.push({ align: curAlign, runs: curRuns });
        curRuns = [];
      }
    }
  }
  if (curRuns.length > 0 || paragraphs.length === 0) {
    paragraphs.push({ align: curAlign, runs: curRuns });
  }
  return { paragraphs };
}

export function parseRtfToHtml(rtf: string): string {
  const doc = parseRtfDocument(rtf);
  const out: string[] = [];
  for (const para of doc.paragraphs) {
    let inner = "";
    for (const run of para.runs) {
      const styles: string[] = [];
      if (run.fontFamily && run.fontFamily !== "Sans") {
        const safeFont = run.fontFamily.replace(/[^A-Za-z0-9 _-]/g, "").trim();
        if (safeFont) {
          styles.push(`font-family: '${escapeHtml(safeFont)}', sans-serif`);
        }
      }
      if (run.fontSizePt !== 12) {
        styles.push(`font-size: ${run.fontSizePt}pt`);
      }
      if (run.fgColor && /^#[0-9a-fA-F]{6}$/.test(run.fgColor)) {
        styles.push(`color: ${run.fgColor}`);
      }
      if (run.bgColor && /^#[0-9a-fA-F]{6}$/.test(run.bgColor)) {
        styles.push(`background-color: ${run.bgColor}`);
      }
      if (run.underline && run.strike) {
        styles.push("text-decoration: underline line-through");
      } else if (run.underline) {
        styles.push("text-decoration: underline");
      } else if (run.strike) {
        styles.push("text-decoration: line-through");
      }
      if (run.bold) styles.push("font-weight: 700");
      if (run.italic) styles.push("font-style: italic");

      const escaped = escapeHtml(run.text);
      if (styles.length > 0) {
        inner += `<span style="${styles.join("; ")};">${escaped}</span>`;
      } else {
        inner += escaped;
      }
    }
    out.push(
      `<p style="text-align:${para.align}; margin: 0 0 0.65em 0;">${inner || "&nbsp;"}</p>`
    );
  }
  return out.join("\n");
}

function escapeRtfText(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const ch = text[i]!;
    if (ch === "\\") out += "\\\\";
    else if (ch === "{") out += "\\{";
    else if (ch === "}") out += "\\}";
    else if (ch === "\t") out += "\\tab ";
    else if (ch === "\n") out += "\\par\n";
    else if (code >= 0x20 && code <= 0x7e) out += ch;
    else {
      const signed = code > 32767 ? code - 65536 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

function hexToRtfRgb(hex: string): string {
  const h = hex.startsWith("#") ? hex.slice(1) : hex;
  if (h.length >= 6) {
    const r = Number.parseInt(h.slice(0, 2), 16) || 0;
    const g = Number.parseInt(h.slice(2, 4), 16) || 0;
    const b = Number.parseInt(h.slice(4, 6), 16) || 0;
    return `\\red${r}\\green${g}\\blue${b};`;
  }
  return "\\red0\\green0\\blue0;";
}

export function serializeRtfDocument(doc: RtfDocument): string {
  const fonts: string[] = ["Sans"];
  const fontMap = new Map<string, number>([["Sans", 0]]);
  const colors: string[] = [];
  const colorMap = new Map<string, number>();

  const registerFont = (f: string): number => {
    const fam = f.trim() || "Sans";
    const existing = fontMap.get(fam);
    if (existing !== undefined) return existing;
    const idx = fonts.length;
    fonts.push(fam);
    fontMap.set(fam, idx);
    return idx;
  };

  const registerColor = (hex?: string): number => {
    if (!hex) return 0;
    const norm = hex.trim().toLowerCase();
    const existing = colorMap.get(norm);
    if (existing !== undefined) return existing;
    const idx = colors.length + 1;
    colors.push(norm);
    colorMap.set(norm, idx);
    return idx;
  };

  const bodyParts: string[] = [];
  for (let pi = 0; pi < doc.paragraphs.length; pi++) {
    const para = doc.paragraphs[pi]!;
    const alCmd =
      para.align === "center"
        ? "\\qc"
        : para.align === "right"
          ? "\\qr"
          : para.align === "justify"
            ? "\\qj"
            : "\\ql";
    let line = `\\pard${alCmd}\\sa120\\sl276\\slmult1 `;
    for (const run of para.runs) {
      const fIdx = registerFont(run.fontFamily);
      const fsHp = Math.max(12, Math.round((run.fontSizePt || 12) * 2));
      const fgIdx = registerColor(run.fgColor);
      const bgIdx = registerColor(run.bgColor);
      let ctrl = `\\f${fIdx}\\fs${fsHp}`;
      if (run.bold) ctrl += "\\b";
      if (run.italic) ctrl += "\\i";
      if (run.underline) ctrl += "\\ul";
      if (run.strike) ctrl += "\\strike";
      if (fgIdx > 0) ctrl += `\\cf${fgIdx}`;
      if (bgIdx > 0) ctrl += `\\highlight${bgIdx}`;
      line += `{${ctrl} ${escapeRtfText(run.text)}}`;
    }
    if (pi < doc.paragraphs.length - 1) line += "\\par\n";
    bodyParts.push(line);
  }

  const fontTbl = fonts
    .map((f, idx) => `{\\f${idx}\\fnil\\fcharset0 ${f};}`)
    .join("");
  const colorTbl =
    colors.length > 0
      ? `{\\colortbl ;${colors.map(hexToRtfRgb).join("")}}\n`
      : "";

  return `{\\rtf1\\ansi\\ansicpg1252\\deff0\\nouicompat\n{\\fonttbl${fontTbl}}\n${colorTbl}\\viewkind4\\uc1\n${bodyParts.join("")}\n}\n`;
}

export function htmlToRtf(html: string): string {
  const paragraphs: RtfParagraph[] = [];
  // Normalize block tags into paragraph chunks
  const blockRegex = /<(p|div|h[1-6]|li)([^>]*)>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  const blocks: Array<{ tag: string; attrs: string; inner: string }> = [];

  while ((match = blockRegex.exec(html)) !== null) {
    blocks.push({
      tag: match[1]!.toLowerCase(),
      attrs: match[2] ?? "",
      inner: match[3] ?? "",
    });
  }

  if (blocks.length === 0) {
    const rawLines = html.replace(/<br\s*\/?>/gi, "\n").split("\n");
    for (const ln of rawLines) {
      blocks.push({ tag: "p", attrs: "", inner: ln });
    }
  }

  for (const blk of blocks) {
    let align: RtfParagraph["align"] = "left";
    const alignMatch = /text-align\s*:\s*(left|center|right|justify)/i.exec(
      blk.attrs
    );
    if (alignMatch) {
      align = alignMatch[1]!.toLowerCase() as RtfParagraph["align"];
    }

    const isHeading = /^h[1-6]$/.test(blk.tag);
    const headingSize =
      blk.tag === "h1"
        ? 20
        : blk.tag === "h2"
          ? 16
          : blk.tag === "h3"
            ? 14
            : 12;

    const runs: RtfRun[] = [];
    const stack: Array<Partial<RtfRun>> = [
      {
        bold: isHeading,
        italic: false,
        underline: false,
        strike: false,
        fontFamily: "Sans",
        fontSizePt: headingSize,
      },
    ];

    const tokenRx = /(<[^>]+>|[^<]+)/g;
    let tok: RegExpExecArray | null;
    while ((tok = tokenRx.exec(blk.inner)) !== null) {
      const part = tok[1]!;
      if (part.startsWith("<")) {
        const lower = part.toLowerCase();
        if (lower.startsWith("</")) {
          if (stack.length > 1) stack.pop();
        } else if (lower.startsWith("<br")) {
          runs.push({
            text: "\n",
            bold: false,
            italic: false,
            underline: false,
            strike: false,
            fontFamily: "Sans",
            fontSizePt: 12,
          });
        } else {
          const prev = stack[stack.length - 1]!;
          const next: Partial<RtfRun> = { ...prev };
          if (/^<(b|strong)\b/.test(lower)) next.bold = true;
          if (/^<(i|em)\b/.test(lower)) next.italic = true;
          if (/^<u\b/.test(lower)) next.underline = true;
          if (/^<(s|strike|del)\b/.test(lower)) next.strike = true;

          const styleAttr = /style\s*=\s*["']([^"']+)["']/i.exec(part)?.[1];
          if (styleAttr) {
            if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(styleAttr))
              next.bold = true;
            if (/font-style\s*:\s*italic/i.test(styleAttr)) next.italic = true;
            if (/text-decoration[^;]*underline/i.test(styleAttr))
              next.underline = true;
            if (/text-decoration[^;]*line-through/i.test(styleAttr))
              next.strike = true;
            const fsMatch = /font-size\s*:\s*(\d+)\s*pt/i.exec(styleAttr);
            if (fsMatch) next.fontSizePt = Number.parseInt(fsMatch[1]!, 10);
            const fgMatch = /(?:^|;)\s*color\s*:\s*(#[0-9a-f]{6})/i.exec(
              styleAttr
            );
            if (fgMatch) next.fgColor = fgMatch[1];
            const bgMatch = /background-color\s*:\s*(#[0-9a-f]{6})/i.exec(
              styleAttr
            );
            if (bgMatch) next.bgColor = bgMatch[1];
          }
          if (!part.endsWith("/>")) stack.push(next);
        }
      } else {
        const txt = unescapeHtml(part);
        if (txt) {
          const cur = stack[stack.length - 1]!;
          runs.push({
            text: txt,
            bold: Boolean(cur.bold),
            italic: Boolean(cur.italic),
            underline: Boolean(cur.underline),
            strike: Boolean(cur.strike),
            fontFamily: cur.fontFamily ?? "Sans",
            fontSizePt: cur.fontSizePt ?? 12,
            ...(cur.fgColor ? { fgColor: cur.fgColor } : {}),
            ...(cur.bgColor ? { bgColor: cur.bgColor } : {}),
          });
        }
      }
    }

    paragraphs.push({ align, runs });
  }

  return serializeRtfDocument({ paragraphs });
}

export function plainTextToRtf(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const paragraphs: RtfParagraph[] = lines.map((line) => ({
    align: "left",
    runs: line
      ? [
          {
            text: line,
            bold: false,
            italic: false,
            underline: false,
            strike: false,
            fontFamily: "Sans",
            fontSizePt: 12,
          },
        ]
      : [],
  }));
  return serializeRtfDocument({ paragraphs });
}

export function rtfToPlainText(rtf: string): string {
  const spans = parseRtfSpans(rtf);
  return spans.map((sp) => sp.text).join("");
}

export function createStarterRtf(title = "Untitled Rich Text Document"): string {
  return serializeRtfDocument({
    paragraphs: [
      {
        align: "left",
        runs: [
          {
            text: title,
            bold: true,
            italic: false,
            underline: false,
            strike: false,
            fontFamily: "Sans",
            fontSizePt: 16,
          },
        ],
      },
      {
        align: "left",
        runs: [
          {
            text: "Start writing rich-text notes, lab protocols, or manuscript excerpts here.",
            bold: false,
            italic: false,
            underline: false,
            strike: false,
            fontFamily: "Sans",
            fontSizePt: 12,
          },
        ],
      },
    ],
  });
}
