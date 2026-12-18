// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import dns from "node:dns/promises";
import net from "node:net";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { BioEntityRecord } from "@imladris/shared";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { requireAuth } from "../auth/rbac.js";

const ArekyerHistoriesBody = z.object({
  serverUrl: z.string().url(),
  apiKey: z.string().min(1).max(256),
});

const ArekyerDatasetsBody = z.object({
  serverUrl: z.string().url(),
  apiKey: z.string().min(1).max(256),
  historyId: z.string().min(1).max(128),
});

function isLocalhostHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]";
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower.startsWith("::ffff:")) {
    return isPrivateOrLoopbackIp(lower.slice(7));
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split(".").map((n) => Number(n));
    const [a = 0, b = 0] = parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(lower)) {
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) return true;
  }
  return false;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (isLocalhostHost(h) && process.env.IMLADRIS_ALLOW_LOCAL_BRIDGE === "1") {
    return false;
  }
  if (
    isLocalhostHost(h) ||
    isPrivateOrLoopbackIp(h) ||
    h === "metadata.google.internal" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  return false;
}

export function validateExternalBridgeUrl(rawUrl: string): {
  ok: true;
  url: URL;
} | {
  ok: false;
  error: string;
} {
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
    isLocalhostHost(parsed.hostname) && process.env.IMLADRIS_ALLOW_LOCAL_BRIDGE === "1";
  if (parsed.protocol === "http:" && !allowLocal) {
    return {
      ok: false,
      error: "Non-local bridge servers must use HTTPS",
    };
  }
  if (!allowLocal && isBlockedPrivateHost(parsed.hostname)) {
    return {
      ok: false,
      error: "Target host is blocked by SSRF security policy",
    };
  }
  return { ok: true, url: parsed };
}

export async function validateResolvedBridgeUrl(rawUrl: string): Promise<
  { ok: true; url: URL } | { ok: false; error: string }
> {
  const base = validateExternalBridgeUrl(rawUrl);
  if (!base.ok) return base;
  const allowLocal =
    isLocalhostHost(base.url.hostname) && process.env.IMLADRIS_ALLOW_LOCAL_BRIDGE === "1";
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

function parseUniProtEntry(obj: Record<string, unknown>, apiUrl: string): BioEntityRecord {
  const primAcc =
    typeof obj.primaryAccession === "string" ? obj.primaryAccession : "UNKNOWN";
  const uniId = typeof obj.uniProtkbId === "string" ? obj.uniProtkbId : primAcc;

  let fullName = uniId;
  const pd = obj.proteinDescription as Record<string, unknown> | undefined;
  const recName = pd?.recommendedName as Record<string, unknown> | undefined;
  const recFull = recName?.fullName as Record<string, unknown> | undefined;
  if (typeof recFull?.value === "string") {
    fullName = recFull.value;
  } else if (Array.isArray(pd?.submissionNames) && pd.submissionNames.length > 0) {
    const sub0 = pd.submissionNames[0] as Record<string, unknown>;
    const subFull = sub0?.fullName as Record<string, unknown> | undefined;
    if (typeof subFull?.value === "string") fullName = subFull.value;
  }

  const org = obj.organism as Record<string, unknown> | undefined;
  const organism =
    typeof org?.scientificName === "string" ? org.scientificName : "Unknown organism";
  const taxonId = typeof org?.taxonId === "number" ? org.taxonId : undefined;

  const seq = obj.sequence as Record<string, unknown> | undefined;
  const seqLen = typeof seq?.length === "number" ? seq.length : undefined;
  const molWt = typeof seq?.molWeight === "number" ? seq.molWeight : undefined;

  const spec =
    seqLen !== undefined && molWt !== undefined
      ? `Length: ${seqLen} aa | Mass: ${molWt} Da`
      : uniId;

  return {
    database: "UniProtKB",
    id: primAcc,
    symbol: uniId,
    name: fullName,
    organism,
    ...(taxonId !== undefined ? { taxonId } : {}),
    spec,
    canonicalUrl: `https://www.uniprot.org/uniprotkb/${encodeURIComponent(primAcc)}/entry`,
    apiUrl,
    ...(seqLen !== undefined ? { sequenceLength: seqLen } : {}),
    ...(molWt !== undefined ? { molecularWeightDa: molWt } : {}),
  };
}

export async function registerBridgeRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  // 1. Yavanna — UniProtKB
  app.get("/api/bridges/yavanna/uniprot", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;
    if (config.airGappedMode) {
      return reply
        .code(403)
        .send({ error: "External bioinformatics bridges are disabled in AIR_GAPPED_MODE" });
    }

    const q = ((req.query as { q?: string }).q ?? "").trim();
    if (!q) {
      return reply.code(400).send({ error: "Missing ?q= query parameter" });
    }

    const clean = q.toUpperCase();
    const directUrl = `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(clean)}.json`;

    try {
      const resp = await fetch(directUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (resp.ok) {
        const obj = (await resp.json()) as Record<string, unknown>;
        return reply.send({ records: [parseUniProtEntry(obj, directUrl)] });
      }

      const searchUrl = `https://rest.uniprot.org/uniprotkb/search?query=${encodeURIComponent(q)}&size=5`;
      const sresp = await fetch(searchUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (!sresp.ok) {
        return reply.code(502).send({ error: `UniProt returned HTTP ${sresp.status}` });
      }
      const sdata = (await sresp.json()) as { results?: Array<Record<string, unknown>> };
      const records = (sdata.results ?? []).map((r) => {
        const acc = typeof r.primaryAccession === "string" ? r.primaryAccession : clean;
        return parseUniProtEntry(
          r,
          `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(acc)}.json`
        );
      });
      return reply.send({ records });
    } catch {
      return reply.code(502).send({ error: "UniProtKB lookup timed out or unreachable" });
    }
  });

  // 2. Yavanna — Ensembl multi-species
  app.get("/api/bridges/yavanna/ensembl", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;
    if (config.airGappedMode) {
      return reply
        .code(403)
        .send({ error: "External bioinformatics bridges are disabled in AIR_GAPPED_MODE" });
    }

    const rawQuery = ((req.query as { query?: string; q?: string }).query ?? (req.query as { q?: string }).q ?? "").trim();
    if (!rawQuery) {
      return reply.code(400).send({ error: "Missing ?query= parameter" });
    }

    let species = "homo_sapiens";
    let symbol = rawQuery;
    const colonIdx = rawQuery.indexOf(":");
    if (colonIdx > 0 && colonIdx + 1 < rawQuery.length) {
      species = rawQuery
        .slice(0, colonIdx)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_");
      symbol = rawQuery.slice(colonIdx + 1).trim();
    }

    const url = symbol.toUpperCase().startsWith("ENS")
      ? `https://rest.ensembl.org/lookup/id/${encodeURIComponent(symbol.toUpperCase())}?content-type=application/json`
      : `https://rest.ensembl.org/lookup/symbol/${encodeURIComponent(species)}/${encodeURIComponent(symbol)}?content-type=application/json`;

    try {
      const resp = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (resp.status === 404) {
        return reply.send({ records: [] });
      }
      if (!resp.ok) {
        return reply.code(502).send({ error: `Ensembl returned HTTP ${resp.status}` });
      }

      const obj = (await resp.json()) as Record<string, unknown>;
      const geneId = typeof obj.id === "string" ? obj.id : symbol;
      const displayName =
        typeof obj.display_name === "string" ? obj.display_name : symbol;
      const assembly =
        typeof obj.assembly_name === "string" ? obj.assembly_name : "GRCh38";
      const seqRegion =
        typeof obj.seq_region_name === "string" ? obj.seq_region_name : "1";
      const startPos = typeof obj.start === "number" ? obj.start : 0;
      const endPos = typeof obj.end === "number" ? obj.end : 0;
      const strand = typeof obj.strand === "number" ? obj.strand : 1;
      const strandSym = strand >= 0 ? "(+)" : "(-)";
      const rawSpecies =
        typeof obj.species === "string" ? obj.species : species;
      const formattedSpecies = rawSpecies
        .replace(/_/g, " ")
        .replace(/^\w/, (c) => c.toUpperCase());
      const speciesUrlSeg = rawSpecies.replace(/^\w/, (c) => c.toUpperCase());

      const record: BioEntityRecord = {
        database: "Ensembl",
        id: geneId,
        symbol: displayName,
        name:
          typeof obj.description === "string" && obj.description
            ? obj.description
            : displayName,
        organism: formattedSpecies,
        ...(rawSpecies === "homo_sapiens" ? { taxonId: 9606 } : {}),
        spec: `Chr ${seqRegion}:${startPos}-${endPos} ${strandSym} (${assembly})`,
        canonicalUrl: `https://www.ensembl.org/${encodeURIComponent(speciesUrlSeg)}/Gene/Summary?g=${encodeURIComponent(geneId)}`,
        apiUrl: url,
      };
      return reply.send({ records: [record] });
    } catch {
      return reply.code(502).send({ error: "Ensembl lookup timed out or unreachable" });
    }
  });

  // 3. Taniquetil — AlphaFold DB / PDB metadata & pLDDT confidence
  app.get("/api/bridges/taniquetil/alphafold", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;
    if (config.airGappedMode) {
      return reply
        .code(403)
        .send({ error: "External bioinformatics bridges are disabled in AIR_GAPPED_MODE" });
    }

    const rawId = ((req.query as { id?: string }).id ?? "").trim().toUpperCase();
    if (!rawId) {
      return reply.code(400).send({ error: "Missing ?id= UniProt accession parameter" });
    }

    try {
      let targetAcc = rawId;
      let resp = await fetch(
        `https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(targetAcc)}`,
        {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(15000),
        }
      );

      if (resp.status === 404) {
        // Fallback: resolve gene symbol or entry name via UniProtKB
        const uResp = await fetch(
          `https://rest.uniprot.org/uniprotkb/search?query=${encodeURIComponent(rawId)}&size=1&fields=accession`,
          {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(10000),
          }
        );
        if (uResp.ok) {
          const uData = (await uResp.json()) as {
            results?: Array<{ primaryAccession?: string }>;
          };
          const resolved = uData.results?.[0]?.primaryAccession;
          if (resolved && resolved !== targetAcc) {
            targetAcc = resolved;
            resp = await fetch(
              `https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(targetAcc)}`,
              {
                headers: { Accept: "application/json" },
                signal: AbortSignal.timeout(15000),
              }
            );
          }
        }
      }

      if (resp.status === 404) {
        return reply.code(404).send({ error: `No AlphaFold structure found for '${rawId}'` });
      }
      if (!resp.ok) {
        return reply.code(502).send({ error: `AlphaFold DB returned HTTP ${resp.status}` });
      }

      const arr = (await resp.json()) as Array<Record<string, unknown>>;
      if (!Array.isArray(arr) || arr.length === 0) {
        return reply.code(404).send({ error: "No prediction records returned" });
      }
      const pred = arr[0]!;
      const startRes = typeof pred.uniprotStart === "number" ? pred.uniprotStart : 1;
      const endRes = typeof pred.uniprotEnd === "number" ? pred.uniprotEnd : 0;
      const seqLength = endRes >= startRes && endRes > 0 ? endRes - startRes + 1 : endRes;

      return reply.send({
        entry: {
          entryId: pred.entryId ?? rawId,
          uniprotAccession: pred.uniprotAccession ?? targetAcc,
          uniprotId: pred.uniprotId ?? "",
          gene: pred.gene ?? "",
          organism: pred.organismScientificName ?? "Unknown",
          sequenceLength: seqLength,
          latestVersion: pred.latestVersion ?? 4,
          fragmentCount: arr.length,
          globalPlddt: pred.globalMetricValue ?? 0,
          plddtFractions: {
            veryHigh: pred.fractionPlddtVeryHigh ?? 0,
            confident: pred.fractionPlddtConfident ?? 0,
            low: pred.fractionPlddtLow ?? 0,
            veryLow: pred.fractionPlddtVeryLow ?? 0,
          },
          pdbUrl: pred.pdbUrl ?? "",
          cifUrl: pred.cifUrl ?? "",
          paeDocUrl: pred.paeDocUrl ?? "",
          canonicalUrl: `https://alphafold.ebi.ac.uk/entry/${encodeURIComponent(String(pred.uniprotAccession ?? targetAcc))}`,
        },
      });
    } catch {
      return reply.code(502).send({ error: "AlphaFold DB lookup timed out or unreachable" });
    }
  });

  // 4. Arekyer — Galaxy Histories (never logs or persists apiKey)
  app.post("/api/bridges/arekyer/histories", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;
    if (config.airGappedMode) {
      return reply
        .code(403)
        .send({ error: "External Galaxy bridge is disabled in AIR_GAPPED_MODE" });
    }

    const parsed = ArekyerHistoriesBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid Galaxy histories request payload" });
    }

    const validated = await validateResolvedBridgeUrl(parsed.data.serverUrl);
    if (!validated.ok) {
      return reply.code(400).send({ error: validated.error });
    }

    const base = validated.url.toString().replace(/\/+$/, "");
    try {
      const resp = await fetch(`${base}/api/histories?deleted=false`, {
        headers: {
          "x-api-key": parsed.data.apiKey,
          Accept: "application/json",
        },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (resp.status === 401 || resp.status === 403) {
        return reply.code(401).send({ error: "Galaxy rejected the provided API key" });
      }
      if (!resp.ok) {
        return reply.code(502).send({ error: `Galaxy returned HTTP ${resp.status}` });
      }
      const raw = (await resp.json()) as Array<Record<string, unknown>>;
      const histories = (Array.isArray(raw) ? raw : []).map((h) => ({
        id: String(h.id ?? ""),
        name: String(h.name ?? "Untitled History"),
        updateTime: typeof h.update_time === "string" ? h.update_time : null,
        published: Boolean(h.published),
      }));
      return reply.send({ histories });
    } catch {
      return reply.code(502).send({ error: "Galaxy server unreachable or timed out" });
    }
  });

  // 5. Arekyer — Galaxy Datasets for a History
  app.post("/api/bridges/arekyer/datasets", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;
    if (config.airGappedMode) {
      return reply
        .code(403)
        .send({ error: "External Galaxy bridge is disabled in AIR_GAPPED_MODE" });
    }

    const parsed = ArekyerDatasetsBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid Galaxy datasets request payload" });
    }

    const validated = await validateResolvedBridgeUrl(parsed.data.serverUrl);
    if (!validated.ok) {
      return reply.code(400).send({ error: validated.error });
    }

    const base = validated.url.toString().replace(/\/+$/, "");
    const hid = encodeURIComponent(parsed.data.historyId);
    try {
      const resp = await fetch(`${base}/api/histories/${hid}/contents?deleted=false`, {
        headers: {
          "x-api-key": parsed.data.apiKey,
          Accept: "application/json",
        },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (resp.status === 401 || resp.status === 403) {
        return reply.code(401).send({ error: "Galaxy rejected the provided API key" });
      }
      if (!resp.ok) {
        return reply.code(502).send({ error: `Galaxy returned HTTP ${resp.status}` });
      }
      const raw = (await resp.json()) as Array<Record<string, unknown>>;
      const datasets = (Array.isArray(raw) ? raw : [])
        .filter((d) => !d.deleted && d.history_content_type !== "dataset_collection")
        .map((d) => ({
          id: String(d.id ?? ""),
          hid: typeof d.hid === "number" ? d.hid : 0,
          name: String(d.name ?? "dataset"),
          extension: String(d.extension ?? "tabular"),
          state: String(d.state ?? "ok"),
          historyId: parsed.data.historyId,
        }));
      return reply.send({ datasets });
    } catch {
      return reply.code(502).send({ error: "Galaxy server unreachable or timed out" });
    }
  });
}
