// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { requireAuth } from "../auth/rbac.js";

function sanitizeBibKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "ref";
}

function escapeBibtex(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([{}%&$#_])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}")
    .trim();
}

export async function registerCitationRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  app.get("/api/citations/resolve", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;

    if (config.airGappedMode) {
      return reply.code(403).send({
        error: "External DOI/arXiv lookups are disabled in AIR_GAPPED_MODE",
      });
    }

    const query = req.query as { id?: string };
    const rawId = query.id?.trim();
    if (!rawId) {
      return reply
        .code(400)
        .send({ error: "Missing ?id= parameter (DOI, PubMed PMID, or arXiv ID)" });
    }

    // Check for PubMed PMID (pmid:12345678, pubmed URL, or 7-9 digit numeric ID)
    const pmidMatch =
      /^(?:pmid\s*:?\s*|https?:\/\/(?:www\.)?pubmed\.ncbi\.nlm\.nih\.gov\/)(\d{5,9})\/?$/i.exec(
        rawId
      ) ?? (/^\d{7,9}$/.test(rawId) ? [rawId, rawId] : null);

    if (pmidMatch && !rawId.includes("10.")) {
      const pmid = pmidMatch[1]!;
      let pmResp: Response;
      try {
        pmResp = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${encodeURIComponent(pmid)}&retmode=json`,
          {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(10000),
          }
        );
      } catch {
        return reply
          .code(502)
          .send({ error: "PubMed E-utilities lookup timed out or unreachable" });
      }
      if (!pmResp.ok) {
        return reply
          .code(502)
          .send({ error: `PubMed lookup failed (HTTP ${pmResp.status})` });
      }
      const pmData = (await pmResp.json()) as {
        result?: Record<
          string,
          {
            title?: string;
            fulljournalname?: string;
            source?: string;
            pubdate?: string;
            volume?: string;
            issue?: string;
            pages?: string;
            authors?: Array<{ name?: string }>;
            articleids?: Array<{ idtype?: string; value?: string }>;
          }
        >;
      };
      const art = pmData.result?.[pmid];
      if (!art || !art.title) {
        return reply.code(404).send({ error: `PubMed PMID ${pmid} not found` });
      }
      const title = art.title.replace(/\.$/, "").trim();
      const journal = art.fulljournalname || art.source || "";
      const year = (art.pubdate ?? "").slice(0, 4) || "2026";
      const authors = (art.authors ?? [])
        .map((a) => a.name ?? "")
        .filter(Boolean);
      const firstAuth = (authors[0]?.split(" ")[0] ?? "pmid").toLowerCase();
      const doiVal =
        art.articleids?.find((aid) => aid.idtype === "doi")?.value ?? "";
      const key = sanitizeBibKey(`${firstAuth}${year}_pmid${pmid}`);
      const bibtex = [
        `@article{${key},`,
        authors.length > 0
          ? `  author = {${authors.map(escapeBibtex).join(" and ")}},`
          : null,
        `  title = {${escapeBibtex(title)}},`,
        journal ? `  journal = {${escapeBibtex(journal)}},` : null,
        `  year = {${escapeBibtex(year)}},`,
        art.volume ? `  volume = {${escapeBibtex(art.volume)}},` : null,
        art.issue ? `  number = {${escapeBibtex(art.issue)}},` : null,
        art.pages ? `  pages = {${escapeBibtex(art.pages)}},` : null,
        doiVal ? `  doi = {${escapeBibtex(doiVal)}},` : null,
        `  pmid = {${pmid}}`,
        `}`,
      ]
        .filter(Boolean)
        .join("\n");

      return reply.send({ key, title, authors, year, pmid, doi: doiVal || undefined, bibtex });
    }

    const cleaned = rawId.replace(/^doi:/i, "").replace(/^arxiv:/i, "").trim();
    const isArxiv = /^\d{4}\.\d{4,5}(v\d+)?$/i.test(cleaned) || /^[a-z-]+\/\d{7}$/i.test(cleaned);

    if (isArxiv) {
      let resp: Response;
      try {
        resp = await fetch(
          `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(cleaned)}`,
          { signal: AbortSignal.timeout(10000) }
        );
      } catch {
        return reply.code(502).send({ error: "arXiv lookup timed out or unreachable" });
      }
      if (!resp.ok) {
        return reply.code(502).send({ error: "arXiv lookup failed" });
      }
      const xml = await resp.text();
      const titleMatch = xml.match(/<entry>[\s\S]*?<title>([\s\S]*?)<\/title>/);
      const publishedMatch = xml.match(/<published>(\d{4})/);
      const authorMatches = [...xml.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map(
        (m) => m[1] ?? ""
      );
      if (!titleMatch) {
        return reply.code(404).send({ error: "arXiv entry not found" });
      }
      const title = (titleMatch[1] ?? "").replace(/\s+/g, " ").trim();
      const year = publishedMatch?.[1] ?? "2026";
      const key = sanitizeBibKey(`arxiv${cleaned}`);
      const bibtex = [
        `@article{${key},`,
        `  title = {${escapeBibtex(title)}},`,
        `  author = {${authorMatches.map(escapeBibtex).join(" and ") || "Unknown"}},`,
        `  year = {${escapeBibtex(year)}},`,
        `  eprint = {${escapeBibtex(cleaned)}},`,
        `  archivePrefix = {arXiv}`,
        `}`,
      ].join("\n");

      return reply.send({ key, title, authors: authorMatches, year, bibtex });
    }

    let doiResp: Response;
    try {
      doiResp = await fetch(
        `https://api.crossref.org/works/${encodeURIComponent(cleaned)}`,
        { signal: AbortSignal.timeout(10000) }
      );
    } catch {
      return reply.code(502).send({ error: "Crossref lookup timed out or unreachable" });
    }
    if (doiResp.status === 404) {
      return reply.code(404).send({ error: "DOI not found" });
    }
    if (!doiResp.ok) {
      return reply.code(502).send({ error: "Crossref lookup failed" });
    }

    const data = (await doiResp.json()) as {
      message?: {
        title?: string[];
        author?: Array<{ given?: string; family?: string }>;
        published?: { "date-parts"?: number[][] };
        "container-title"?: string[];
      };
    };
    const msg = data.message;
    const title = msg?.title?.[0] ?? cleaned;
    const authors = (msg?.author ?? []).map((a) =>
      [a.given, a.family].filter(Boolean).join(" ")
    );
    const year = String(msg?.published?.["date-parts"]?.[0]?.[0] ?? "2026");
    const journal = msg?.["container-title"]?.[0] ?? "";
    const doiHash = crypto.createHash("sha256").update(cleaned).digest("hex").slice(0, 6);
    const key = sanitizeBibKey(
      `${authors[0]?.split(" ").pop() ?? "ref"}${year}_${doiHash}`
    );
    const bibtex = [
      `@article{${key},`,
      `  title = {${escapeBibtex(title)}},`,
      `  author = {${authors.map(escapeBibtex).join(" and ") || "Unknown"}},`,
      journal ? `  journal = {${escapeBibtex(journal)}},` : null,
      `  year = {${escapeBibtex(year)}},`,
      `  doi = {${escapeBibtex(cleaned)}}`,
      `}`,
    ]
      .filter(Boolean)
      .join("\n");

    return reply.send({ key, title, authors, year, bibtex });
  });
}
