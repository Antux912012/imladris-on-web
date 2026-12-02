// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ExecuteEngineSchema,
  // Qual
  parseQualSpans,
  wrapQualSpan,
  stripQualSpans,
  computeSdvHashSync,
  computeCohensKappa,
  computeFleissKappa,
  computeKrippendorffAlpha,
  computeFisherExact,
  computeSaturationCurve,
  computeQualBiostats,
  buildQualNetwork,
  serializeToCx2,
  parseFromCx2,
  serializeToGraphML,
  parseFromGraphML,
  exportEvidenceMatrix,
  // Elbereth
  calculateSampleSize,
  generatePowerCurve,
  generateCdiscSnippet,
  // Yavanna / Taniquetil / Arekyer
  analyzeOligo,
  reverseComplement,
  calculateDdCt,
  generateBioEntitySnippet,
  generateAlphaFoldSnippet,
  generateGalaxySnippet,
  // MathChem
  naturalMathToLatex,
  chemicalToLatex,
  MATH_CHEM_PRESETS,
  // Mermaid
  parseMermaidGraph,
  serializeMermaidGraph,
  MERMAID_TEMPLATES,
  // RTF
  parseRtfToHtml,
  htmlToRtf,
  plainTextToRtf,
  rtfToPlainText,
  createStarterRtf,
  // Templates
  PUBLISHER_TEMPLATES,
  CITATION_STYLES,
  PRESENTATION_TEMPLATES,
  generateLatexDocument,
  generateRprojContent,
  // Themes
  THEME_PALETTES,
  GNOME_ACCENT_COLORS,
  // Outline
  extractDocumentOutline,
  extractCrossRefLabels,
  analyzeManuscriptStats,
  // Help Hub
  HELP_DOMAINS,
  searchHelpEntries,
  lookupHelpSymbol,
  // DataGrid
  parseTabularData,
} from "../index.js";

describe("@imladris/shared Native Parity", () => {
  it("supports sql in ExecuteEngineSchema", () => {
    expect(ExecuteEngineSchema.parse("sql")).toBe("sql");
    expect(ExecuteEngineSchema.parse("r")).toBe("r");
    expect(() => ExecuteEngineSchema.parse("cobol")).toThrow();
  });

  it("computes FIPS 180-4 SHA-256 SDV hash matching Node crypto", () => {
    const samples = ["", "abc", "Patient cohort TP53 mutation — αβγ", "a".repeat(200)];
    for (const s of samples) {
      const expected = crypto.createHash("sha256").update(s, "utf8").digest("hex");
      expect(computeSdvHashSync(s)).toBe(expected);
    }
  });

  it("parses, wraps, and strips {.qual} spans while ignoring fenced code blocks", () => {
    const wrapped = wrapQualSpan("Sleep quality improved markedly", {
      id: "q-11111111",
      codeId: "efficacy",
      coderId: "alice",
      domain: "clinical",
      entityId: "TP53",
    });
    const doc = [
      "---",
      "title: Study",
      "---",
      "```r",
      "# [not a span]{.qual code=\"ignore\"}",
      "```",
      `Line prose: ${wrapped} and [Mild fatigue noted]{.qual id="q-22222222" code="adverse" coder="bob"}.`,
    ].join("\n");

    const spans = parseQualSpans(doc, "notes.qmd");
    expect(spans).toHaveLength(2);
    expect(spans[0]!.id).toBe("q-11111111");
    expect(spans[0]!.codeId).toBe("efficacy");
    expect(spans[0]!.entityId).toBe("TP53");
    expect(spans[1]!.coderId).toBe("bob");

    const stripped = stripQualSpans(doc);
    expect(stripped).toContain("Sleep quality improved markedly");
    expect(stripped).toContain("Mild fatigue noted");
    expect(stripped).not.toContain("{.qual id=\"q-11111111\"");
    // Fenced code untouched
    expect(stripped).toContain('# [not a span]{.qual code="ignore"}');
  });

  it("computes Cohen's Kappa, Fleiss' Kappa, Krippendorff's Alpha, Fisher's Exact, Saturation, and CX2/GraphML", () => {
    const cohen = computeCohensKappa(
      ["A", "A", "B", "B", "C", "C"],
      ["A", "A", "B", "C", "C", "C"]
    );
    expect(cohen.statistic).toBeGreaterThan(0.7);
    expect(cohen.nUnits).toBe(6);

    // Classic Fleiss (1971) 3-category example -> high agreement
    const fleiss = computeFleissKappa([
      [3, 0, 0],
      [0, 3, 0],
      [0, 0, 3],
      [2, 1, 0],
    ]);
    expect(fleiss.statistic).toBeGreaterThan(0.6);
    expect(fleiss.nRaters).toBe(3);

    const kripp = computeKrippendorffAlpha([
      ["A", "A", "A"],
      ["B", "B", null],
      ["C", "C", "C"],
    ]);
    expect(kripp.statistic).toBeCloseTo(1.0, 5);

    // Known 2x2 table: [[8, 1], [1, 8]] -> strongly significant two-sided Fisher p < 0.01
    const fisher = computeFisherExact(8, 1, 1, 8);
    expect(fisher.pValueTwoSided).toBeLessThan(0.01);
    expect(fisher.oddsRatio).toBeCloseTo(64, 5);

    const segs = [
      { id: "q1", docPath: "d1.qmd", lineStart: 1, lineEnd: 1, excerpt: "e1", codeId: "efficacy", domain: "bio", coderId: "r1", entityId: "TP53", sdvHash: "h1" },
      { id: "q2", docPath: "d1.qmd", lineStart: 1, lineEnd: 1, excerpt: "e1", codeId: "efficacy", domain: "bio", coderId: "r2", entityId: "TP53", sdvHash: "h1" },
      { id: "q3", docPath: "d1.qmd", lineStart: 2, lineEnd: 2, excerpt: "e2", codeId: "safety", domain: "bio", coderId: "r1", entityId: "TP53", sdvHash: "h2" },
      { id: "q4", docPath: "d2.qmd", lineStart: 1, lineEnd: 1, excerpt: "e3", codeId: "biomarker", domain: "bio", coderId: "r2", sdvHash: "h3" },
    ];
    const sat = computeSaturationCurve(segs);
    expect(sat).toHaveLength(2);
    expect(sat[0]!.cumulativeUniqueCodes).toBe(2);
    expect(sat[1]!.cumulativeUniqueCodes).toBe(3);

    const report = computeQualBiostats(segs);
    expect(report.totalSegments).toBe(4);
    expect(report.uniqueCodes).toBe(3);
    expect(report.cohensKappa.statistic).toBeCloseTo(1.0, 5);

    const graph = buildQualNetwork(
      [{ id: "efficacy", label: "Efficacy", color: "#3584e4" }],
      segs,
      "bipartite"
    );
    expect(graph.nodes.length).toBeGreaterThanOrEqual(4);
    expect(graph.edges.length).toBeGreaterThanOrEqual(3);

    const cx2 = serializeToCx2(graph, "TestNet");
    const parsedCx2 = parseFromCx2(cx2);
    expect(parsedCx2.name).toBe("TestNet");
    expect(parsedCx2.nodes.length).toBe(graph.nodes.length);
    expect(parsedCx2.edges.length).toBe(graph.edges.length);

    const graphml = serializeToGraphML(graph);
    const parsedGml = parseFromGraphML(graphml);
    expect(parsedGml.nodes.length).toBe(graph.nodes.length);
    expect(parsedGml.edges.length).toBe(graph.edges.length);

    const csv = exportEvidenceMatrix(segs, "csv");
    expect(csv).toContain("span_id,doc_path");
    expect(csv).toContain("efficacy");
    const qmd = exportEvidenceMatrix(segs, "qmd");
    expect(qmd).toContain("| Span ID |");
  });

  it("calculates ICH E9 Elbereth sample size, power curve, and CDISC snippets", () => {
    const cont = calculateSampleSize({
      model: "continuous",
      alpha: 0.05,
      power: 0.8,
      effectSize: 0.5,
      allocationRatio: 1,
      dropoutPercent: 10,
    });
    expect(cont.valid).toBe(true);
    expect(cont.n1).toBeGreaterThanOrEqual(63);
    expect(cont.n1).toBeLessThanOrEqual(66);
    expect(cont.enrolledN).toBeGreaterThan(cont.evaluableN);

    const prop = calculateSampleSize({
      model: "proportions",
      alpha: 0.05,
      power: 0.8,
      p1: 0.3,
      p2: 0.5,
      dropoutPercent: 0,
    });
    expect(prop.valid).toBe(true);
    expect(prop.n1).toBeGreaterThan(90);

    const surv = calculateSampleSize({
      model: "survival",
      alpha: 0.05,
      power: 0.8,
      hazardRatio: 0.65,
      eventProbability: 0.6,
      dropoutPercent: 10,
    });
    expect(surv.valid).toBe(true);
    expect(surv.requiredEvents).toBeGreaterThan(150);

    const curve = generatePowerCurve({
      model: "continuous",
      alpha: 0.05,
      power: 0.8,
      effectSize: 0.5,
    }, 10);
    expect(curve).toHaveLength(10);
    expect(curve[9]!.power).toBeGreaterThan(curve[0]!.power);

    const rSnippet = generateCdiscSnippet("adsl_table1", "r", { dataset: "adsl" });
    expect(rSnippet).toContain("gtsummary::tbl_summary");
    const pyCox = generateCdiscSnippet("cox_ph", "python", { dataset: "adtte" });
    expect(pyCox).toContain("CoxPHFitter");
  });

  it("analyzes Yavanna oligos, ddCt, and generates bio/AlphaFold/Galaxy snippets", () => {
    const oligo = analyzeOligo("5'-CCTCTGTTCCACATACAGG-3'");
    expect(oligo.length).toBe(19);
    expect(oligo.isRna).toBe(false);
    expect(oligo.gcPercent).toBeGreaterThan(50);
    expect(oligo.tmCelsius).toBeGreaterThan(50);
    expect(oligo.molecularWeightDa).toBeGreaterThan(5000);
    expect(reverseComplement("ATGC")).toBe("GCAT");

    const ddct = calculateDdCt(20, 18, 22, 18);
    expect(ddct.deltaDeltaCt).toBe(-2);
    expect(ddct.foldChange).toBeCloseTo(4, 5);

    const afR = generateAlphaFoldSnippet("P04637", "r");
    expect(afR).toContain("bio3d::read.pdb");
    const afPy = generateAlphaFoldSnippet("P04637", "python");
    expect(afPy).toContain("biotite");
    const galR = generateGalaxySnippet("https://usegalaxy.org", "ds123", "counts.tsv", "r");
    expect(galR).toContain("httr2::request");
    const galPy = generateGalaxySnippet("https://usegalaxy.org", "ds123", "counts.csv", "python");
    expect(galPy).toContain("pd.read_csv");

    const bioMd = generateBioEntitySnippet(
      {
        database: "UniProtKB",
        id: "P04637",
        symbol: "P53_HUMAN",
        name: "Cellular tumor antigen p53",
        organism: "Homo sapiens",
        spec: "Length: 393 aa",
        canonicalUrl: "https://www.uniprot.org/uniprotkb/P04637/entry",
        apiUrl: "https://rest.uniprot.org/uniprotkb/P04637.json",
      },
      "markdown"
    );
    expect(bioMd).toContain("P04637");
  });

  it("converts natural math and chemistry to LaTeX", () => {
    expect(MATH_CHEM_PRESETS.length).toBeGreaterThanOrEqual(16);
    const quad = naturalMathToLatex("x = (-b +- sqrt(b^2 - 4*a*c)) / (2*a)");
    expect(quad.latex).toContain("\\frac");
    expect(quad.latex).toContain("\\pm");
    expect(quad.latex).toContain("\\sqrt");

    const chem = chemicalToLatex("6CO2(g) + 6H2O(l) ->[h*nu] C6H12O6(aq) + 6O2(g)");
    expect(chem.latex).toContain("\\xrightarrow{h\\nu}");
    expect(chem.latex).toContain("\\text{C}\\text{O}_{2}");
    expect(chem.mhchem).toContain("h\\nu");
  });

  it("round-trips Mermaid flowcharts, mindmaps, sequences, and state diagrams", () => {
    expect(MERMAID_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    for (const tpl of MERMAID_TEMPLATES) {
      const graph = parseMermaidGraph(tpl.source);
      expect(graph.kind).toBe(tpl.kind);
      expect(graph.nodes.length).toBeGreaterThan(0);
      const serialized = serializeMermaidGraph(graph);
      const reparsed = parseMermaidGraph(serialized);
      expect(reparsed.kind).toBe(graph.kind);
      expect(reparsed.nodes.length).toBe(graph.nodes.length);
    }
  });

  it("round-trips RTF 1.x <-> HTML and plain text", () => {
    const starter = createStarterRtf("Lab Protocol");
    expect(starter.startsWith("{\\rtf1")).toBe(true);
    expect(rtfToPlainText(starter)).toContain("Lab Protocol");

    const html = parseRtfToHtml(starter);
    expect(html).toContain("font-weight: 700");
    expect(html).toContain("Lab Protocol");

    const roundTripped = htmlToRtf('<p style="text-align:center;"><b>Bold</b> and <i>Italic</i></p>');
    expect(roundTripped).toContain("\\qc");
    expect(roundTripped).toContain("\\b");
    expect(roundTripped).toContain("\\i");
    expect(rtfToPlainText(roundTripped)).toBe("Bold and Italic");

    const plainRtf = plainTextToRtf("Line 1\nLine 2");
    expect(rtfToPlainText(plainRtf)).toBe("Line 1\nLine 2");
  });

  it("provides 10 publishers, 10 citation styles, presentation decks, .Rproj, and 18 palettes", () => {
    expect(PUBLISHER_TEMPLATES).toHaveLength(10);
    expect(CITATION_STYLES).toHaveLength(10);
    expect(PRESENTATION_TEMPLATES.length).toBeGreaterThanOrEqual(8);
    expect(THEME_PALETTES).toHaveLength(18);
    expect(GNOME_ACCENT_COLORS.length).toBeGreaterThanOrEqual(9);

    const tex = generateLatexDocument("ieee", "ieee", "My Paper & Study", "Ada Lovelace");
    expect(tex).toContain("\\documentclass[journal]{IEEEtran}");
    expect(tex).toContain("My Paper \\& Study");

    const rproj = generateRprojContent({ numSpacesForTab: 4 });
    expect(rproj).toContain("Version: 1.0");
    expect(rproj).toContain("NumSpacesForTab: 4");
  });

  it("extracts document outline, cross-ref labels, and manuscript stats", () => {
    const qmd = [
      "---",
      "title: Demo",
      "---",
      "# Introduction {#sec-intro}",
      "See @smith2025 and @fig-plot.",
      "",
      "```{r}",
      "#| label: fig-plot",
      "#| fig-cap: \"Main plot\"",
      "plot(1:10)",
      "```",
      "",
      "$$E = mc^2$$",
    ].join("\n");

    const outline = extractDocumentOutline(qmd, "paper.qmd");
    expect(outline.some((o) => o.kind === "heading" && o.title === "Introduction")).toBe(true);
    expect(outline.some((o) => o.kind === "chunk" && o.title.includes("fig-plot"))).toBe(true);

    const refs = extractCrossRefLabels(qmd);
    expect(refs.some((r) => r.label === "sec-intro" && r.kind === "sec")).toBe(true);
    expect(refs.some((r) => r.label === "fig-plot" && r.kind === "fig")).toBe(true);

    const stats = analyzeManuscriptStats(qmd);
    expect(stats.headings).toBe(1);
    expect(stats.codeChunks).toBe(1);
    expect(stats.citations).toBe(1);
    expect(stats.equations).toBe(1);
  });

  it("provides all 11 Help Hub domains with search and symbol lookup", () => {
    expect(HELP_DOMAINS).toHaveLength(11);
    const hit = lookupHelpSymbol("coxph");
    expect(hit?.domain.id).toBe("cran-packages");
    const cx2Hits = searchHelpEntries("cx2");
    expect(cx2Hits.length).toBeGreaterThan(0);
  });

  it("parses CSV, VCF, BED, and GTF with 50-col pagination and NA/Inf-aware numeric sort", () => {
    // 60-column CSV to test 50-col pagination
    const header60 = Array.from({ length: 60 }, (_, i) => `col${i}`).join(",");
    const row60 = Array.from({ length: 60 }, (_, i) => String(i)).join(",");
    const wide = parseTabularData(`${header60}\n${row60}\n`, "wide.csv");
    expect(wide.totalColumns).toBe(60);
    expect(wide.columns).toHaveLength(50);
    const page2 = parseTabularData(`${header60}\n${row60}\n`, "wide.csv", { colOffset: 50, colLimit: 50 });
    expect(page2.columns).toHaveLength(10);
    expect(page2.columns[0]).toBe("col50");

    // NA/NaN/Inf-aware numeric sort
    const csvData = 'gene,score\nA,NA\nB,10.5\nC,-Inf\nD,Inf\nE,2.1\nF,NaN\n';
    const sorted = parseTabularData(csvData, "scores.csv", { sortBy: "score", sortDir: "asc" });
    expect(sorted.rows.map((r) => r[0])).toEqual(["C", "E", "B", "D", "A", "F"]);

    // VCF
    const vcf = [
      "##fileformat=VCFv4.2",
      "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO",
      "chr17\t7674220\trs28934576\tC\tT\t99\tPASS\tGENE=TP53",
    ].join("\n");
    const vcfPage = parseTabularData(vcf, "variants.vcf.gz");
    expect(vcfPage.format).toBe("vcf");
    expect(vcfPage.columns[0]).toBe("CHROM");
    expect(vcfPage.rows[0]![2]).toBe("rs28934576");
    expect(vcfPage.metadataHeaders).toHaveLength(1);

    // BED
    const bed = "chr1\t100\t250\tpeak1\t500\t+\n";
    const bedPage = parseTabularData(bed, "peaks.bed");
    expect(bedPage.format).toBe("bed");
    expect(bedPage.columns.slice(0, 3)).toEqual(["chrom", "chromStart", "chromEnd"]);

    // GTF
    const gtf = 'chr1\tHAVANA\tgene\t11869\t14409\t.\t+\t.\tgene_id "ENSG00000223972"\n';
    const gtfPage = parseTabularData(gtf, "genes.gtf");
    expect(gtfPage.format).toBe("gtf");
    expect(gtfPage.columns).toHaveLength(9);
    expect(gtfPage.rows[0]![2]).toBe("gene");
  });
});
