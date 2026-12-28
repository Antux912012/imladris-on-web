// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface OligoAnalysis {
  sequence: string;
  reverseComplement: string;
  length: number;
  isRna: boolean;
  isMixed: boolean;
  hadInvalidChars: boolean;
  counts: { A: number; T: number; G: number; C: number; U: number; degenerate: number };
  gcPercent: number;
  tmCelsius: number;
  molecularWeightDa: number;
  naConcentrationMm: number;
  optimalForQpcr: boolean;
  markdownTable: string;
}

export interface QpcrResult {
  valid: boolean;
  error?: string;
  deltaCtTreat: number;
  deltaCtControl: number;
  deltaDeltaCt: number;
  foldChange: number;
  log2FoldChange: number;
}

export interface BioEntityRecord {
  database: "UniProtKB" | "Ensembl" | "AlphaFold" | "Galaxy";
  id: string;
  symbol: string;
  name: string;
  organism: string;
  taxonId?: number;
  spec: string;
  canonicalUrl: string;
  apiUrl: string;
  sequenceLength?: number;
  molecularWeightDa?: number;
}

const IUPAC_DNA_COMPLEMENT: Record<string, string> = {
  A: "T",
  T: "A",
  U: "A",
  G: "C",
  C: "G",
  R: "Y",
  Y: "R",
  S: "S",
  W: "W",
  K: "M",
  M: "K",
  B: "V",
  V: "B",
  D: "H",
  H: "D",
  N: "N",
};

const IUPAC_GC_FRACTION: Record<string, number> = {
  A: 0,
  T: 0,
  U: 0,
  W: 0,
  G: 1,
  C: 1,
  S: 1,
  R: 0.5,
  Y: 0.5,
  K: 0.5,
  M: 0.5,
  N: 0.5,
  B: 2 / 3,
  V: 2 / 3,
  D: 1 / 3,
  H: 1 / 3,
};

export function sanitizeOligoSequence(raw: string): {
  cleaned: string;
  hadInvalidChars: boolean;
} {
  const stripped = raw
    .toUpperCase()
    .replace(/5'/g, "")
    .replace(/3'/g, "")
    .replace(/[-\s]/g, "");

  let cleaned = "";
  let hadInvalidChars = false;
  for (let i = 0; i < stripped.length; i++) {
    const c = stripped[i]!;
    if (c in IUPAC_DNA_COMPLEMENT) {
      cleaned += c;
    } else {
      hadInvalidChars = true;
    }
  }
  return { cleaned, hadInvalidChars };
}

export function reverseComplement(sequence: string): string {
  const { cleaned } = sanitizeOligoSequence(sequence);
  const isRna = cleaned.includes("U") && !cleaned.includes("T");
  let out = "";
  for (let i = cleaned.length - 1; i >= 0; i--) {
    const c = cleaned[i]!;
    const comp = IUPAC_DNA_COMPLEMENT[c] ?? "N";
    out += isRna && comp === "T" ? "U" : comp;
  }
  return out;
}

// SantaLucia (1998) unified nearest-neighbor DNA parameters (dH in kcal/mol, dS in cal/(mol*K))
const NN_PARAMS_DNA: Record<string, { dH: number; dS: number }> = {
  AA: { dH: -7.9, dS: -22.2 },
  TT: { dH: -7.9, dS: -22.2 },
  AT: { dH: -7.2, dS: -20.4 },
  TA: { dH: -7.2, dS: -21.3 },
  CA: { dH: -8.5, dS: -22.7 },
  TG: { dH: -8.5, dS: -22.7 },
  GT: { dH: -8.4, dS: -22.4 },
  AC: { dH: -8.4, dS: -22.4 },
  CT: { dH: -7.8, dS: -21.0 },
  AG: { dH: -7.8, dS: -21.0 },
  GA: { dH: -8.2, dS: -22.2 },
  TC: { dH: -8.2, dS: -22.2 },
  CG: { dH: -10.6, dS: -27.2 },
  GC: { dH: -9.8, dS: -24.4 },
  GG: { dH: -8.0, dS: -19.9 },
  CC: { dH: -8.0, dS: -19.9 },
};

/**
 * SantaLucia (1998) nearest-neighbor DNA Tm calculation with monovalent salt correction.
 * Returns null for sequences shorter than 8 nt or containing non-ACGT bases.
 */
export function calculateSantaLuciaTm(
  sequence: string,
  naConcentrationMm = 50,
  oligoConcentrationNm = 250
): number | null {
  const seq = sequence.toUpperCase();
  const n = seq.length;
  if (n < 8 || !/^[ACGT]+$/.test(seq)) return null;

  let dH = 0;
  let dS = 0;
  for (let i = 0; i < n - 1; i++) {
    const pair = seq.slice(i, i + 2);
    const param = NN_PARAMS_DNA[pair];
    if (!param) return null;
    dH += param.dH;
    dS += param.dS;
  }

  // Initiation parameters (SantaLucia 1998)
  const first = seq[0]!;
  const last = seq[n - 1]!;
  for (const endBase of [first, last]) {
    if (endBase === "G" || endBase === "C") {
      dH += 0.1;
      dS += -2.8;
    } else {
      dH += 2.3;
      dS += 4.1;
    }
  }

  // Symmetry correction for self-complementary sequences
  const isSelfComp = seq === reverseComplement(seq);
  if (isSelfComp) {
    dS += -1.4;
  }

  // Monovalent salt correction (SantaLucia 1998, Eq. 22)
  const naM = Math.max(1, naConcentrationMm) / 1000.0;
  const dSSalt = dS + 0.368 * (n - 1) * Math.log(naM);
  const ctM = Math.max(1, oligoConcentrationNm) * 1e-9;
  const R = 1.987; // cal / (mol * K)
  const denom = dSSalt + R * Math.log(ctM / (isSelfComp ? 1 : 4));
  if (denom === 0) return null;

  return (dH * 1000.0) / denom - 273.15;
}

/**
 * Computes primer/oligonucleotide biophysical metrics matching native Yavanna BioEntityPopover.
 * Supports all 16 IUPAC degenerate bases and optional Na+ salt adjustment relative to 50 mM Na+.
 */
export function analyzeOligo(
  sequence: string,
  naConcentrationMm = 50
): OligoAnalysis {
  const { cleaned, hadInvalidChars } = sanitizeOligoSequence(sequence);
  const n = cleaned.length;
  const naMm = Math.max(1, naConcentrationMm || 50);

  let countA = 0;
  let countT = 0;
  let countU = 0;
  let countG = 0;
  let countC = 0;
  let countDegenerate = 0;
  let effGC = 0;
  let effAT = 0;

  for (let i = 0; i < n; i++) {
    const c = cleaned[i]!;
    if (c === "A") countA++;
    else if (c === "T") countT++;
    else if (c === "U") countU++;
    else if (c === "G") countG++;
    else if (c === "C") countC++;
    else countDegenerate++;

    const gcFrac = IUPAC_GC_FRACTION[c] ?? 0.5;
    effGC += gcFrac;
    effAT += 1 - gcFrac;
  }

  const isMixed = countT > 0 && countU > 0;
  const isRna = countU > 0 && countT === 0;
  const gcPercent = n > 0 ? (effGC / n) * 100.0 : 0.0;

  let tmCelsius = 0.0;
  if (n > 0) {
    const nnTm =
      !isRna && !isMixed && countDegenerate === 0 && n >= 8
        ? calculateSantaLuciaTm(cleaned, naMm)
        : null;
    if (nnTm !== null) {
      tmCelsius = nnTm;
    } else if (n < 14) {
      // Wallace Rule fallback (degenerate-aware / short oligos)
      tmCelsius = 2.0 * effAT + 4.0 * effGC;
    } else {
      // Salt-adjusted Marmur-Doty fallback (RNA / degenerate IUPAC)
      const baseTm = 64.9 + (41.0 * (effGC - 16.4)) / n;
      const saltAdj =
        Math.abs(naMm - 50) > 1e-6 ? 16.6 * Math.log10(naMm / 50.0) : 0.0;
      tmCelsius = baseTm + saltAdj;
    }
  }

  let mw = 0.0;
  if (n > 0) {
    const countTU = countT + countU;
    if (isRna) {
      // Average RNA NMP weight for degenerate positions: (329.21+306.17+345.21+305.18)/4 = 321.44
      mw =
        countA * 329.21 +
        countTU * 306.17 +
        countG * 345.21 +
        countC * 305.18 +
        countDegenerate * 321.44 -
        61.96;
    } else {
      // Average DNA dNMP weight for degenerate positions: (313.21+304.2+329.21+289.18)/4 = 308.95
      mw =
        countA * 313.21 +
        countTU * 304.2 +
        countG * 329.21 +
        countC * 289.18 +
        countDegenerate * 308.95 -
        61.96;
    }
    if (mw < 0) mw = 0;
  }

  const revComp = reverseComplement(cleaned);
  const optimalForQpcr =
    !isMixed &&
    n >= 16 &&
    n <= 30 &&
    gcPercent >= 40.0 &&
    gcPercent <= 60.0 &&
    tmCelsius >= 55.0 &&
    tmCelsius <= 65.0;

  const markdownTable =
    n === 0
      ? ""
      : [
          "| Oligo Parameter | Specification |",
          "| :--- | :--- |",
          `| **Forward Sequence (5' → 3')** | \`5'-${cleaned}-3'\` |`,
          `| **Reverse Complement (5' → 3')** | \`5'-${revComp}-3'\` |`,
          `| **Length ($N$)** | ${n} nt${isMixed ? " (Warning: mixed T+U bases)" : ""} |`,
          `| **GC Content** | ${gcPercent.toFixed(1)}% |`,
          `| **Estimated $T_m$ (${naMm} mM Na⁺)** | ${tmCelsius.toFixed(1)} °C |`,
          `| **Molecular Weight (${isRna ? "ssRNA" : "ssDNA"})** | ${mw.toFixed(1)} Da |`,
        ].join("\n");

  return {
    sequence: cleaned,
    reverseComplement: revComp,
    length: n,
    isRna,
    isMixed,
    hadInvalidChars,
    counts: { A: countA, T: countT, G: countG, C: countC, U: countU, degenerate: countDegenerate },
    gcPercent: Number(gcPercent.toFixed(2)),
    tmCelsius: Number(tmCelsius.toFixed(2)),
    molecularWeightDa: Number(mw.toFixed(2)),
    naConcentrationMm: naMm,
    optimalForQpcr,
    markdownTable,
  };
}

/**
 * Livak & Schmittgen (2001) 2^(-ΔΔCt) relative gene expression quantification.
 */
export function calculateDdCt(
  targetTreat: number,
  refTreat: number,
  targetCtrl: number,
  refCtrl: number
): QpcrResult {
  const inputs = [targetTreat, refTreat, targetCtrl, refCtrl];
  if (inputs.some((v) => !Number.isFinite(v) || v <= 0 || v > 60)) {
    return {
      valid: false,
      error: "All Ct values must be finite numbers in (0, 60].",
      deltaCtTreat: 0,
      deltaCtControl: 0,
      deltaDeltaCt: 0,
      foldChange: 0,
      log2FoldChange: 0,
    };
  }
  const deltaCtTreat = targetTreat - refTreat;
  const deltaCtControl = targetCtrl - refCtrl;
  const deltaDeltaCt = deltaCtTreat - deltaCtControl;
  const foldChange = Math.pow(2, -deltaDeltaCt);
  const log2FoldChange = -deltaDeltaCt;
  return {
    valid: true,
    deltaCtTreat: Number(deltaCtTreat.toFixed(4)),
    deltaCtControl: Number(deltaCtControl.toFixed(4)),
    deltaDeltaCt: Number(deltaDeltaCt.toFixed(4)),
    foldChange: Number(foldChange.toFixed(6)),
    log2FoldChange: Number(log2FoldChange.toFixed(4)),
  };
}

function sanitizeChunkLabel(raw: string, fallback: string): string {
  const s = raw.replace(/[^A-Za-z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return s || fallback;
}

function escapeLiteral(raw: string): string {
  return raw.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]/g, "");
}

function stripNewlines(raw: string): string {
  return raw.replace(/[\r\n]+/g, " ").trim();
}

export function generateBioEntitySnippet(
  entity: BioEntityRecord,
  language: "r" | "python" | "markdown"
): string {
  const cleanId = sanitizeChunkLabel(entity.id, "entity");
  const safeDb = stripNewlines(entity.database);
  const safeId = stripNewlines(entity.id);
  const safeName = stripNewlines(entity.name || entity.symbol);
  const safeSpec = stripNewlines(entity.spec);
  const safeApiUrl = escapeLiteral(entity.apiUrl);

  if (language === "markdown") {
    const today = new Date().toISOString().slice(0, 10);
    return `[**${safeName}** (${safeDb}:${safeId} | ${safeSpec} | Verified: ${today})](${entity.canonicalUrl})`;
  }
  if (language === "r") {
    return `\`\`\`{r yavanna-${cleanId}, message=FALSE}
# YAVANNA BIO-ENTITY PROVENANCE: ${safeDb}:${safeId} (${safeName})
entity_url <- "${safeApiUrl}"
entity_json <- jsonlite::fromJSON(entity_url)
str(entity_json, max.level = 2)
\`\`\`
`;
  }
  return `\`\`\`{python}
#| label: yavanna-${cleanId}
# YAVANNA BIO-ENTITY PROVENANCE: ${safeDb}:${safeId} (${safeName})
import requests
resp = requests.get("${safeApiUrl}", headers={"Accept": "application/json"}, timeout=10)
resp.raise_for_status()
entity_data = resp.json()
print(list(entity_data.keys())[:10])
\`\`\`
`;
}

export function generateAlphaFoldSnippet(
  uniprotId: string,
  language: "r" | "python"
): string {
  const acc = uniprotId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "") || "P04637";
  const label = sanitizeChunkLabel(`AF-${acc}-F1`, "structure");
  const pdbUrl = `https://alphafold.ebi.ac.uk/files/AF-${acc}-F1-model_v4.pdb`;
  const cifUrl = `https://alphafold.ebi.ac.uk/files/AF-${acc}-F1-model_v4.cif`;
  const paeUrl = `https://alphafold.ebi.ac.uk/files/AF-${acc}-F1-predicted_aligned_error_v4.json`;

  if (language === "r") {
    return `\`\`\`{r taniquetil-${label}, message=FALSE}
# TANIQUETIL ALPHAFOLD PROVENANCE: AF-${acc}-F1 (bio3d)
af_pdb_url <- "${pdbUrl}"
af_pae_url <- "${paeUrl}"
af_pdb_file <- tempfile(fileext = ".pdb")
utils::download.file(af_pdb_url, af_pdb_file, quiet = TRUE)
pdb_model <- bio3d::read.pdb(af_pdb_file)
# Extract per-residue pLDDT stored in B-factor column
plddt_scores <- pdb_model$atom[pdb_model$calpha, "b"]
summary(plddt_scores)
\`\`\`
`;
  }
  return `\`\`\`{python}
#| label: taniquetil-${label}
# TANIQUETIL ALPHAFOLD PROVENANCE: AF-${acc}-F1 (biotite / mmCIF + PAE)
import requests
import biotite.structure.io.pdbx as pdbx

af_cif_url = "${cifUrl}"
af_pae_url = "${paeUrl}"
cif_resp = requests.get(af_cif_url, timeout=15)
cif_resp.raise_for_status()
cif_path = "AF-${acc}-F1.cif"
with open(cif_path, "w", encoding="utf-8") as _f:
    _f.write(cif_resp.text)
pae_resp = requests.get(af_pae_url, timeout=15)
pae_resp.raise_for_status()
pae_data = pae_resp.json()
print(f"Saved {cif_path}; PAE records: {len(pae_data)}")
\`\`\`
`;
}

export function generateGalaxySnippet(
  serverUrl: string,
  datasetId: string,
  datasetName: string,
  language: "r" | "python",
  historyId = "history"
): string {
  const normUrl = escapeLiteral(serverUrl.trim().replace(/\/+$/, ""));
  const safeId = datasetId.replace(/\.\.|[/\\"' \r\n]/g, "_") || "dataset";
  const safeHist = historyId.replace(/\.\.|[/\\"' \r\n]/g, "_") || "history";
  const safeName = datasetName.replace(/\.\.|[/\\"'\r\n]/g, "_").trim() || "dataset.tsv";
  const ext = safeName.split(".").pop()?.toLowerCase() ?? "";
  const isCsv = ext === "csv";
  const isTsv = ext === "tsv" || ext === "tabular" || ext === "txt";
  const label = sanitizeChunkLabel(safeId, "galaxy");

  if (language === "r") {
    const reader = isCsv ? "readr::read_csv" : "readr::read_tsv";
    const loadLine =
      isCsv || isTsv
        ? `galaxy_df <- ${reader}(dest_path, show_col_types = FALSE)\nhead(galaxy_df)`
        : `galaxy_file <- dest_path\nmessage(paste("Cached dataset file at:", galaxy_file))`;

    return `\`\`\`{r arekyer-galaxy-${label}, message=FALSE}
# AREKYER PROVENANCE RECORD
# Server: ${normUrl}
# History ID: ${safeHist}
# Dataset ID: ${safeId} (${stripNewlines(datasetName)})

galaxy_url <- "${normUrl}/api/datasets/${safeId}/display"
if (!nzchar(Sys.getenv("GALAXY_API_KEY"))) stop("Set GALAXY_API_KEY in your environment.")
req <- httr2::request(galaxy_url) |>
  httr2::req_headers("x-api-key" = Sys.getenv("GALAXY_API_KEY")) |>
  httr2::req_timeout(300)
dir.create("./data/galaxy", recursive = TRUE, showWarnings = FALSE)
dest_path <- file.path("./data/galaxy", "${safeId}_${safeName}")
if (!file.exists(dest_path)) {
  httr2::req_perform(req, path = dest_path)
}
${loadLine}
\`\`\`
`;
  }

  const readLine = isCsv
    ? `galaxy_df = pd.read_csv(dest_path)\ngalaxy_df.head()`
    : isTsv
      ? `galaxy_df = pd.read_csv(dest_path, sep="\\t")\ngalaxy_df.head()`
      : `galaxy_file = dest_path\nprint(f"Cached dataset file at: {dest_path}")`;

  return `\`\`\`{python arekyer-galaxy-${label}}
# AREKYER PROVENANCE RECORD
# Server: ${normUrl}
# History ID: ${safeHist}
# Dataset ID: ${safeId} (${stripNewlines(datasetName)})

import os
import requests
${isCsv || isTsv ? "import pandas as pd\n" : ""}
galaxy_url = "${normUrl}/api/datasets/${safeId}/display"
galaxy_key = os.environ.get("GALAXY_API_KEY")
if not galaxy_key:
    raise RuntimeError("Set GALAXY_API_KEY in your environment.")

cache_dir = os.path.join(".", "data", "galaxy")
os.makedirs(cache_dir, exist_ok=True)
dest_path = os.path.join(cache_dir, "${safeId}_${safeName}")

if not os.path.exists(dest_path):
    with requests.get(galaxy_url, headers={"x-api-key": galaxy_key}, stream=True, timeout=300) as resp:
        resp.raise_for_status()
        with open(dest_path, "wb") as f:
            for chunk in resp.iter_content(chunk_size=1048576):
                if chunk:
                    f.write(chunk)

${readLine}
\`\`\`
`;
}
