// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useState } from "react";
import { marked } from "marked";
import katex from "katex";
import { parseRtfToHtml } from "@imladris/shared";
import { useWorkspaceStore } from "../state/workspaceStore";

function stripFrontmatter(src: string): string {
  if (!src.startsWith("---")) return src;
  const end = src.indexOf("\n---", 3);
  if (end === -1) return src;
  return src.slice(end + 4).trimStart();
}

function sanitizePreviewHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<(iframe|object|embed|form|base)\b[^>]*>.*?<\/\1>/gi, "")
    .replace(/<(iframe|object|embed|meta|base)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

function renderMathAndMarkdown(raw: string, dark: boolean): string {
  let text = stripFrontmatter(raw);

  // Convert Quarto callout blocks ::: {.callout-note} ... ::: into blockquotes
  text = text.replace(
    /:::\s*\{\.callout-(\w+)[^}]*\}\s*\n([\s\S]*?)\n:::/g,
    (_m, kind: string, body: string) => {
      const label = kind.charAt(0).toUpperCase() + kind.slice(1);
      const quoted = body
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n");
      return `> **${label}**\n${quoted}`;
    }
  );

  // Protect fenced code blocks (``` / ~~~) and inline backticks from math regexes
  const codeTokens: string[] = [];
  text = text.replace(
    /(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n\2[ \t]*(?=\n|$)|$)|(`+)([^`\n]+?)\3/g,
    (match) => {
      const idx = codeTokens.push(match) - 1;
      return `\uE000IML_CODE_${idx}\uE001`;
    }
  );

  // Replace display math $$...$$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false });
    } catch {
      return expr;
    }
  });

  // Replace inline math $...$
  text = text.replace(/\$([^\n$]+?)\$/g, (_m, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false });
    } catch {
      return expr;
    }
  });

  // Restore protected code blocks and inline code spans
  text = text.replace(
    /\uE000IML_CODE_(\d+)\uE001/g,
    (_m, idx: string) => codeTokens[Number(idx)] ?? ""
  );

  const bodyHtml = sanitizePreviewHtml(marked.parse(text, { async: false }) as string);
  const bg = dark ? "#1e1e1e" : "#ffffff";
  const fg = dark ? "#eeeeee" : "#2e3436";
  const codeBg = dark ? "#2a2a2a" : "#f3f3f3";
  const border = dark ? "#3d3d3d" : "#d5d5d5";
  const thBg = dark ? "#262626" : "#f5f5f5";
  const muted = dark ? "#9a9996" : "#555555";

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;" />
<style>
  body {
    font-family: system-ui, -apple-system, sans-serif;
    line-height: 1.6;
    max-width: 780px;
    margin: 0 auto;
    padding: 20px 24px;
    color: ${fg};
    background: ${bg};
  }
  pre, code {
    font-family: ui-monospace, monospace;
    background: ${codeBg};
    border-radius: 4px;
  }
  pre { padding: 10px 12px; overflow-x: auto; }
  code { padding: 1px 4px; }
  table { border-collapse: collapse; width: 100%; margin: 12px 0; }
  th, td { border: 1px solid ${border}; padding: 6px 10px; text-align: left; }
  th { background: ${thBg}; }
  blockquote { border-left: 3px solid #3584e4; margin: 10px 0; padding-left: 12px; color: ${muted}; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

export function LivePreviewPane() {
  const { docContent, activeFilePath, theme } = useWorkspaceStore();
  const [debouncedContent, setDebouncedContent] = useState(docContent);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedContent(docContent);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [docContent]);

  const isRawHtml = Boolean(activeFilePath?.toLowerCase().endsWith(".html"));
  const isRtf = Boolean(activeFilePath?.toLowerCase().endsWith(".rtf"));
  const srcDoc = useMemo(() => {
    if (isRawHtml) {
      const cspMeta = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;" />`;
      return `<!doctype html><html><head><meta charset="utf-8" />${cspMeta}</head><body>${sanitizePreviewHtml(debouncedContent)}</body></html>`;
    }
    if (isRtf) {
      const dark = theme === "dark";
      const bg = dark ? "#1e1e1e" : "#ffffff";
      const fg = dark ? "#eeeeee" : "#2e3436";
      return `<!doctype html><html><head><meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;" /><style>body{font-family:system-ui,sans-serif;line-height:1.6;max-width:780px;margin:0 auto;padding:24px;color:${fg};background:${bg};}</style></head><body>${sanitizePreviewHtml(parseRtfToHtml(debouncedContent))}</body></html>`;
    }
    return renderMathAndMarkdown(debouncedContent, theme === "dark");
  }, [debouncedContent, isRawHtml, isRtf, theme]);

  return (
    <iframe
      title="Imladris Live Preview"
      sandbox=""
      srcDoc={srcDoc}
      className="h-full w-full border-0"
      style={{ backgroundColor: "var(--bg-surface)" }}
    />
  );
}
