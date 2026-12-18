// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import dns from "node:dns/promises";
import net from "node:net";

export function isLocalhostHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h === "127.0.0.1" || h === "::1";
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  let clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (clean.startsWith("::ffff:")) {
    clean = clean.slice("::ffff:".length);
  }
  const kind = net.isIP(clean);
  if (kind === 4) {
    const parts = clean.split(".").map((p) => Number.parseInt(p, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (kind === 6) {
    if (clean === "::" || clean === "::1") return true;
    if (clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("fe80")) {
      return true;
    }
    return false;
  }
  return true;
}

export function validateExternalUrlSyntax(
  rawUrl: string,
  options: { allowLocalhostHttp?: boolean } = {}
): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "Invalid server URL" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Only HTTP(S) URLs are supported" };
  }
  const allowLocal =
    options.allowLocalhostHttp === true &&
    isLocalhostHost(parsed.hostname) &&
    process.env.IMLADRIS_ALLOW_LOCAL_BRIDGE === "1";

  if (parsed.protocol === "http:" && !allowLocal) {
    return {
      ok: false,
      error: "External URLs must use HTTPS",
    };
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && isPrivateOrLoopbackIp(host) && !allowLocal) {
    return { ok: false, error: "Target IP is blocked by SSRF security policy" };
  }
  if (!allowLocal && (host.toLowerCase() === "localhost" || host.toLowerCase().endsWith(".internal") || host.toLowerCase().endsWith(".local"))) {
    return { ok: false, error: "Target host is blocked by SSRF security policy" };
  }
  return { ok: true, url: parsed };
}

export async function validateResolvedExternalUrl(
  rawUrl: string,
  options: { allowLocalhostHttp?: boolean } = {}
): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  const base = validateExternalUrlSyntax(rawUrl, options);
  if (!base.ok) return base;

  const allowLocal =
    options.allowLocalhostHttp === true &&
    isLocalhostHost(base.url.hostname) &&
    process.env.IMLADRIS_ALLOW_LOCAL_BRIDGE === "1";
  if (allowLocal) {
    return base;
  }

  const host = base.url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    return isPrivateOrLoopbackIp(host)
      ? { ok: false, error: "Resolved IP is blocked by SSRF security policy" }
      : base;
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0) {
      return { ok: false, error: "Unable to resolve target host" };
    }
    for (const rec of records) {
      if (isPrivateOrLoopbackIp(rec.address)) {
        return { ok: false, error: "Target DNS resolves to a private/loopback IP" };
      }
    }
  } catch {
    return { ok: false, error: "Unable to resolve target host" };
  }
  return base;
}
