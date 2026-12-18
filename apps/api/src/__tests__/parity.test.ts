// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../server.js";

function extractCookie(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers["set-cookie"];
  if (Array.isArray(raw) && raw.length > 0) {
    return String(raw[0]).split(";")[0] ?? "";
  }
  if (typeof raw === "string") {
    return raw.split(";")[0] ?? "";
  }
  return "";
}

describe("@imladris/api Native Parity Routes", () => {
  let tmpRoot: string;
  let built: BuiltApp;
  let airGappedBuilt: BuiltApp;
  let mockOllama: http.Server;
  let mockOllamaUrl: string;
  let ownerCookie: string;
  let editorCookie: string;
  let wsId: string;

  beforeAll(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "imladris-parity-test-"));

    // Spin up a local mock Ollama server for AI direct-edit tests
    mockOllama = http.createServer((req, res) => {
      if (req.url === "/api/chat" && req.method === "POST") {
        let raw = "";
        req.on("data", (chunk) => (raw += chunk));
        req.on("end", () => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              message: {
                // Intentionally return fenced code WITHOUT #| options to prove server preserves them
                content: "```r\n# Edited by AI\nx <- rnorm(200)\nmean(x)\n```",
              },
            })
          );
        });
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => mockOllama.listen(0, "127.0.0.1", resolve));
    const addr = mockOllama.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    mockOllamaUrl = `http://127.0.0.1:${port}`;

    built = await buildApp({
      databaseUrl: `file:${path.join(tmpRoot, "test.sqlite")}`,
      workspacesRoot: path.join(tmpRoot, "workspaces"),
      jwtSecret: "test-jwt-secret-key-32-chars-minimum",
      authMode: "team",
      aiLocalUrl: mockOllamaUrl,
      aiAllowCloud: true,
      airGappedMode: false,
    });

    airGappedBuilt = await buildApp({
      databaseUrl: `file:${path.join(tmpRoot, "airgap.sqlite")}`,
      workspacesRoot: path.join(tmpRoot, "airgap-workspaces"),
      jwtSecret: "test-jwt-secret-key-32-chars-minimum",
      authMode: "team",
      airGappedMode: true,
    });

    const reg1 = await built.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        email: "coder1@example.org",
        displayName: "CoderOne",
        password: "strong-password-123",
      },
    });
    ownerCookie = extractCookie(reg1);

    const reg2 = await built.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        email: "coder2@example.org",
        displayName: "CoderTwo",
        password: "strong-password-456",
      },
    });
    editorCookie = extractCookie(reg2);

    const wsRes = await built.app.inject({
      method: "POST",
      url: "/api/workspaces",
      headers: { cookie: ownerCookie },
      payload: { name: "Parity Study" },
    });
    wsId = wsRes.json().workspace.id as string;

    const inv = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/invites`,
      headers: { cookie: ownerCookie },
      payload: { role: "EDITOR", maxUses: 2 },
    });
    const token = inv.json().invite.token as string;
    await built.app.inject({
      method: "POST",
      url: `/api/invites/${token}/accept`,
      headers: { cookie: editorCookie },
    });
  });

  afterAll(async () => {
    await built.close();
    await airGappedBuilt.close();
    await new Promise<void>((resolve) => mockOllama.close(() => resolve()));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("handles Qual CRUD, SDV sync, blinded isolation, biostats, CX2/GraphML export+import, and ALCOA+ audit", async () => {
    // Create, update, list, delete code
    const c1 = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/qual/codes`,
      headers: { cookie: ownerCookie },
      payload: { id: "efficacy", label: "Treatment Efficacy", color: "#3584e4" },
    });
    expect(c1.statusCode).toBe(201);

    const c2 = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/qual/codes`,
      headers: { cookie: ownerCookie },
      payload: { id: "temp_code", label: "Temp", color: "#e01b24" },
    });
    expect(c2.statusCode).toBe(201);

    const patchRes = await built.app.inject({
      method: "PATCH",
      url: `/api/workspaces/${wsId}/qual/codes/efficacy`,
      headers: { cookie: ownerCookie },
      payload: { label: "Clinical Efficacy", rationale: "Clarified codebook label" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().code.label).toBe("Clinical Efficacy");

    const delRes = await built.app.inject({
      method: "DELETE",
      url: `/api/workspaces/${wsId}/qual/codes/temp_code`,
      headers: { cookie: ownerCookie },
    });
    expect(delRes.statusCode).toBe(200);

    // Sync spans from two coders
    const content = [
      'Line 1: [Improved sleep score]{.qual id="q-a1" code="efficacy" coder="coder1@example.org" entity="TP53"}',
      'Line 2: [Improved sleep score]{.qual id="q-b1" code="efficacy" coder="coder2@example.org" entity="TP53"}',
      'Line 3: [Mild nausea]{.qual id="q-a2" code="adverse" coder="coder1@example.org"}',
      'Line 4: [Mild nausea]{.qual id="q-b2" code="adverse" coder="coder2@example.org"}',
    ].join("\n");

    const syncRes = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/qual/sync`,
      headers: { cookie: ownerCookie },
      payload: { path: "interviews/p01.qmd", content },
    });
    expect(syncRes.statusCode).toBe(200);
    expect(syncRes.json().segments).toHaveLength(4);
    expect(syncRes.json().sdvHash).toMatch(/^[0-9a-f]{64}$/);

    // Blinded dual-coding isolation
    const allSegs = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/qual/segments?path=interviews/p01.qmd&blinded=0`,
      headers: { cookie: ownerCookie },
    });
    expect(allSegs.json().segments).toHaveLength(4);

    const blindedOwner = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/qual/segments?path=interviews/p01.qmd&blinded=1`,
      headers: { cookie: ownerCookie },
    });
    expect(blindedOwner.json().segments).toHaveLength(2);
    expect(
      blindedOwner.json().segments.every((s: { coderId: string }) => s.coderId === "coder1@example.org")
    ).toBe(true);

    // Biostats
    const bioRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/qual/biostats`,
      headers: { cookie: ownerCookie },
    });
    expect(bioRes.statusCode).toBe(200);
    expect(bioRes.json().report.totalSegments).toBe(4);
    expect(bioRes.json().report.uniqueCoders).toBe(2);

    // Evidence export
    const evRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/qual/evidence?format=csv`,
      headers: { cookie: ownerCookie },
    });
    expect(evRes.statusCode).toBe(200);
    expect(evRes.json().rows).toHaveLength(4);
    expect(evRes.json().exported).toContain("span_id,doc_path");

    // Network CX2 & GraphML export + import
    const cx2Res = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/qual/network?mode=bipartite&format=cx2`,
      headers: { cookie: ownerCookie },
    });
    expect(cx2Res.statusCode).toBe(200);
    const cx2Str = cx2Res.json().serialized as string;
    expect(cx2Str).toContain('"CXVersion": "2.0"');

    const impCx2 = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/qual/network/import`,
      headers: { cookie: ownerCookie },
      payload: { format: "cx2", data: cx2Str },
    });
    expect(impCx2.statusCode).toBe(200);
    expect(impCx2.json().graph.nodes.length).toBeGreaterThan(0);

    const gmlRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/qual/network?mode=cooccurrence&format=graphml`,
      headers: { cookie: ownerCookie },
    });
    expect(gmlRes.statusCode).toBe(200);
    const gmlStr = gmlRes.json().serialized as string;
    expect(gmlStr).toContain("<graphml");

    const impGml = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/qual/network/import`,
      headers: { cookie: ownerCookie },
      payload: { format: "graphml", data: gmlStr },
    });
    expect(impGml.statusCode).toBe(200);
    expect(impGml.json().graph.nodes.length).toBeGreaterThan(0);

    // Immutable ALCOA+ audit log
    const auditRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/qual/audit`,
      headers: { cookie: ownerCookie },
    });
    expect(auditRes.statusCode).toBe(200);
    const actions = auditRes.json().entries.map((e: { action: string }) => e.action);
    expect(actions).toContain("CREATE_CODE");
    expect(actions).toContain("UPDATE_CODE");
    expect(actions).toContain("DELETE_CODE");
    expect(actions).toContain("SYNC_SPANS");
    expect(actions).toContain("IMPORT_NETWORK");
  });

  it("enforces AIR_GAPPED_MODE and HTTPS validation on external bridges", async () => {
    const regAg = await airGappedBuilt.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        email: "airgap@example.org",
        displayName: "AirGap",
        password: "strong-password-789",
      },
    });
    const agCookie = extractCookie(regAg);

    for (const url of [
      "/api/bridges/yavanna/uniprot?q=P04637",
      "/api/bridges/yavanna/ensembl?query=BRCA1",
      "/api/bridges/taniquetil/alphafold?id=P04637",
    ]) {
      const r = await airGappedBuilt.app.inject({
        method: "GET",
        url,
        headers: { cookie: agCookie },
      });
      expect(r.statusCode).toBe(403);
    }

    const galAg = await airGappedBuilt.app.inject({
      method: "POST",
      url: "/api/bridges/arekyer/histories",
      headers: { cookie: agCookie },
      payload: { serverUrl: "https://usegalaxy.org", apiKey: "secret-key" },
    });
    expect(galAg.statusCode).toBe(403);

    // Non-local HTTP URL rejected on non-airgapped instance
    const badHttp = await built.app.inject({
      method: "POST",
      url: "/api/bridges/arekyer/histories",
      headers: { cookie: ownerCookie },
      payload: { serverUrl: "http://usegalaxy.org", apiKey: "secret-key" },
    });
    expect(badHttp.statusCode).toBe(400);
    expect(badHttp.json().error).toContain("HTTPS");
  });

  it("inspects CSV, gzipped .csv.gz, and VCF files via DataGrid route", async () => {
    const wsDir = path.join(tmpRoot, "workspaces", wsId, "data");
    fs.mkdirSync(wsDir, { recursive: true });

    const csvText = "sample,arm,value\ns1,treat,12.4\ns2,ctrl,5.1\ns3,treat,NA\n";
    fs.writeFileSync(path.join(wsDir, "cohort.csv"), csvText, "utf8");
    fs.writeFileSync(path.join(wsDir, "cohort.csv.gz"), zlib.gzipSync(Buffer.from(csvText, "utf8")));

    const vcfText = "##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\nchr7\t55249071\trs121434568\tC\tT\t100\tPASS\tGENE=EGFR\n";
    fs.writeFileSync(path.join(wsDir, "muts.vcf"), vcfText, "utf8");

    const csvRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/datagrid?path=data/cohort.csv&sortBy=value&sortDir=desc`,
      headers: { cookie: ownerCookie },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.json().format).toBe("csv");
    expect(csvRes.json().rows[0][0]).toBe("s1");
    expect(csvRes.json().rows[2][0]).toBe("s3"); // NA sorts last

    const gzRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/datagrid?path=data/cohort.csv.gz`,
      headers: { cookie: ownerCookie },
    });
    expect(gzRes.statusCode).toBe(200);
    expect(gzRes.json().totalRows).toBe(3);

    const vcfRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/datagrid?path=data/muts.vcf`,
      headers: { cookie: ownerCookie },
    });
    expect(vcfRes.statusCode).toBe(200);
    expect(vcfRes.json().format).toBe("vcf");
    expect(vcfRes.json().rows[0][2]).toBe("rs121434568");
  });

  it("exports review comments rebuttal & bundle and merges sidecar threads safely", async () => {
    const createRes = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/comments`,
      headers: { cookie: ownerCookie },
      payload: {
        path: "manuscript.qmd",
        anchorLine: 12,
        anchorQuote: "p = 0.04",
        body: "Please report exact 95% CI as well.",
      },
    });
    expect(createRes.statusCode).toBe(201);

    const rebRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/comments/rebuttal?path=manuscript.qmd`,
      headers: { cookie: ownerCookie },
    });
    expect(rebRes.statusCode).toBe(200);
    expect(rebRes.json().openCount).toBe(1);
    expect(rebRes.json().markdown).toContain("Point-by-Point Reviewer Response");
    expect(rebRes.json().markdown).toContain("Please report exact 95% CI");

    const expRes = await built.app.inject({
      method: "GET",
      url: `/api/workspaces/${wsId}/comments/export?path=manuscript.qmd`,
      headers: { cookie: ownerCookie },
    });
    expect(expRes.statusCode).toBe(200);
    const exportedThreads = expRes.json().threads;
    expect(exportedThreads).toHaveLength(1);

    // Merging existing + 1 new thread deduplicates the existing one and imports the new one
    const mergeRes = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/comments/merge`,
      headers: { cookie: editorCookie },
      payload: {
        path: "manuscript.qmd",
        threads: [
          ...exportedThreads,
          {
            anchorLine: 28,
            anchorQuote: "Table 1",
            resolved: false,
            messages: [{ body: "Clarify units in Table 1." }],
          },
        ],
      },
    });
    expect(mergeRes.statusCode).toBe(200);
    expect(mergeRes.json().mergedThreads).toBe(1);
    expect(mergeRes.json().skipped).toBe(1);
  });

  it("preserves #| Quarto options on AI direct-edit and enforces PHI Lock", async () => {
    // PHI Lock blocks cloud provider even when AI_ALLOW_CLOUD=true
    const phiBlocked = await built.app.inject({
      method: "POST",
      url: "/api/ai/direct-edit",
      headers: { cookie: ownerCookie },
      payload: {
        instruction: "Refactor plot",
        code: "plot(cars)",
        language: "r",
        provider: "cloud",
        phiLock: true,
      },
    });
    expect(phiBlocked.statusCode).toBe(403);
    expect(phiBlocked.json().error).toContain("PHI");

    // Local direct-edit preserves all #| Quarto options
    const editRes = await built.app.inject({
      method: "POST",
      url: "/api/ai/direct-edit",
      headers: { cookie: ownerCookie },
      payload: {
        instruction: "Increase sample size to 200",
        code: '#| label: fig-dist\n#| echo: false\n#| fig-cap: "Distribution"\nx <- rnorm(100)\nmean(x)',
        language: "r",
        provider: "local",
        temperature: 0.2,
      },
    });
    expect(editRes.statusCode).toBe(200);
    const json = editRes.json();
    expect(json.preservedOptions).toEqual([
      "#| label: fig-dist",
      "#| echo: false",
      '#| fig-cap: "Distribution"',
    ]);
    expect(json.editedCode.startsWith("#| label: fig-dist\n#| echo: false\n#| fig-cap: \"Distribution\"\n")).toBe(true);
    expect(json.editedCode).toContain("rnorm(200)");
    expect(json.diffSummary).toContain("lines");
  });

  it("blocks .git/config writes and restricts validation-report to ADMIN", async () => {
    const gitWrite = await built.app.inject({
      method: "POST",
      url: `/api/workspaces/${wsId}/files`,
      headers: { cookie: ownerCookie },
      payload: { path: ".git/config", content: "[core]\nfsmonitor = evil" },
    });
    expect(gitWrite.statusCode).toBe(400);

    const unauth = await built.app.inject({
      method: "GET",
      url: "/api/compliance/validation-report",
    });
    expect(unauth.statusCode).toBe(401);

    const nonAdmin = await built.app.inject({
      method: "GET",
      url: "/api/compliance/validation-report",
      headers: { cookie: editorCookie },
    });
    expect(nonAdmin.statusCode).toBe(403);

    const res = await built.app.inject({
      method: "GET",
      url: "/api/compliance/validation-report",
      headers: { cookie: ownerCookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.service).toBe("imladris-api");
    expect(body.version).toBe("0.3.0");
    expect(typeof body.timestamp).toBe("string");
    expect(body.airGappedMode).toBe(false);
    expect(body.aiAllowCloud).toBe(true);
    expect(body.authMode).toBe("team");
    expect(body.databaseDialect).toBe("sqlite");
    expect(typeof body.totalAuditEvents).toBe("number");
    expect(typeof body.totalElectronicSignatures).toBe("number");
    expect(body.sha256Attestation).toMatch(/^[a-f0-9]{64}$/);

    const { sha256Attestation, ...metadata } = body;
    const expectedHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(metadata), "utf8")
      .digest("hex");
    expect(sha256Attestation).toBe(expectedHash);
  });
});
