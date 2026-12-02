// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface OligoAnalysis {
  sequence: string;
  reverseComplement: string;
  length: number;
  isRna: boolean;
  hadInvalidChars: boolean;
  counts: { A: number; T: number; G: number; C: number; U: number };
  gcPercent: number;
  tmCelsius: number;
  molecularWeightDa: number;
  naConcentrationMm: number;
  optimalForQpcr: boolean;
  markdownTable: string;
}

export interface QpcrResult {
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
    if (c === "A" || c === "T" || c === "G" || c === "C" || c === "U") {
      cleaned += c;
    } else {
      hadInvalidChars = true;
    }
  }
  return { cleaned, hadInvalidChars };
}

export function reverseComplement(sequence: string): string {
  const { cleaned } = sanitizeOligoSequence(sequence);
  const isRna = cleaned.includes("U");
  let out = "";
  for (let i = cleaned.length - 1; i >= 0; i--) {
    const c = cleaned[i]!;
    if (c === "A") out += isRna ? "U" : "T";
    else if (c === "T" || c === "U") out += "A";
    else if (c === "G") out += "C";
    else if (c === "C") out += "G";
  }
  return out;
}

/**
 * Computes primer/oligonucleotide biophysical metrics matching native Yavanna BioEntityPopover.
 * Includes optional Na+ salt adjustment relative to the 50 mM Na+ baseline.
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

  for (let i = 0; i < n; i++) {
    const c = cleaned[i]!;
    if (c === "A") countA++;
    else if (c === "T") countT++;
    else if (c === "U") countU++;
    else if (c === "G") countG++;
    else if (c === "C") countC++;
  }

  const isRna = countU > 0;
  const countTU = countT + countU;
  const gcPercent = n > 0 ? ((countG + countC) / n) * 100.0 : 0.0;

  let tmCelsius = 0.0;
  if (n > 0) {
    if (n < 14) {
      // Wallace Rule
      tmCelsius = 2.0 * (countA + countTU) + 4.0 * (countG + countC);
    } else {
      // Salt-adjusted Marmur-Doty (baseline 50 mM Na+) + Howley/Schildkraut salt correction
      const baseTm = 64.9 + (41.0 * (countG + countC - 16.4)) / n;
      const saltAdj =
        Math.abs(naMm - 50) > 1e-6 ? 16.6 * Math.log10(naMm / 50.0) : 0.0;
      tmCelsius = baseTm + saltAdj;
    }
  }

  let mw = 0.0;
  if (n > 0) {
    if (isRna) {
      mw =
        countA * 329.21 +
        countTU * 306.17 +
        countG * 345.21 +
        countC * 305.18 -
        61.96;
    } else {
      mw =
        countA * 313.21 +
        countTU * 304.2 +
        countG * 329.21 +
        countC * 289.18 -
        61.96;
    }
    if (mw < 0) mw = 0;
  }

  const revComp = reverseComplement(cleaned);
  const optimalForQpcr =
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
          `| **Length ($N$)** | ${n} nt |`,
          `| **GC Content** | ${gcPercent.toFixed(1)}% |`,
          `| **Estimated $T_m$ (${naMm} mM Na⁺)** | ${tmCelsius.toFixed(1)} °C |`,
          `| **Molecular Weight (${isRna ? "ssRNA" : "ssDNA"})** | ${mw.toFixed(1)} Da |`,
        ].join("\n");

  return {
    sequence: cleaned,
    reverseComplement: revComp,
    length: n,
    isRna,
    hadInvalidChars,
    counts: { A: countA, T: countT, G: countG, C: countC, U: countU },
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
  const deltaCtTreat = targetTreat - refTreat;
  const deltaCtControl = targetCtrl - refCtrl;
  const deltaDeltaCt = deltaCtTreat - deltaCtControl;
  const foldChange = Math.pow(2, -deltaDeltaCt);
  const log2FoldChange = -deltaDeltaCt;
  return {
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
