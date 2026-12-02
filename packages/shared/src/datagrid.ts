// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface DataGridColumnStats {
  name: string;
  dtype: "numeric" | "string" | "boolean";
  nonNullCount: number;
  nullCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
}

export interface DataGridPage {
  format: "csv" | "tsv" | "vcf" | "bed" | "gtf" | "dataframe";
  columns: string[];
  totalColumns: number;
  colOffset: number;
  colLimit: number;
  rows: string[][];
  totalRows: number;
  filteredRows: number;
  rowOffset: number;
  rowLimit: number;
  columnStats: DataGridColumnStats[];
  metadataHeaders?: string[];
}

export interface DataGridOptions {
  rowOffset?: number;
  rowLimit?: number;
  colOffset?: number;
  colLimit?: number; // defaults to 50 columns per page (native parity)
  sortBy?: string;
  sortDir?: "asc" | "desc";
  search?: string;
}

const MISSING_TOKENS = new Set([
  "",
  "na",
  "n/a",
  "nan",
  "null",
  "none",
  ".",
  "-",
]);

function isMissingValue(raw: string): boolean {
  return MISSING_TOKENS.has(raw.trim().toLowerCase());
}

/**
 * Parses numeric values including +/-Inf, NaN, and scientific notation.
 * Returns null for non-numeric or missing strings.
 */
function parseNumericAware(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (lower === "na" || lower === "n/a" || lower === "null" || lower === "none" || lower === ".") {
    return null;
  }
  if (lower === "nan") return Number.NaN;
  if (lower === "inf" || lower === "+inf" || lower === "infinity" || lower === "+infinity") {
    return Number.POSITIVE_INFINITY;
  }
  if (lower === "-inf" || lower === "-infinity") {
    return Number.NEGATIVE_INFINITY;
  }
  const num = Number(s);
  return Number.isNaN(num) ? null : num;
}

/**
 * RFC-4180 compliant delimiter-separated parser supporting quoted fields,
 * escaped quotes (""), and embedded newlines inside quotes.
 */
function parseRfc4180(content: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const len = content.length;

  for (let i = 0; i < len; i++) {
    const c = content[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (i + 1 < len && content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else {
      if (c === '"' && field.length === 0) {
        inQuotes = true;
      } else if (c === delimiter) {
        row.push(field);
        field = "";
      } else if (c === "\r") {
        if (i + 1 < len && content[i + 1] === "\n") i++;
        row.push(field);
        field = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else if (c === "\n") {
        row.push(field);
        field = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else {
        field += c;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }
  return rows;
}

function detectFormat(filename: string): "csv" | "tsv" | "vcf" | "bed" | "gtf" {
  let lower = filename.trim().toLowerCase();
  if (lower.endsWith(".gz")) lower = lower.slice(0, -3);
  if (lower.endsWith(".vcf")) return "vcf";
  if (lower.endsWith(".bed")) return "bed";
  if (lower.endsWith(".gtf") || lower.endsWith(".gff") || lower.endsWith(".gff3")) {
    return "gtf";
  }
  if (lower.endsWith(".tsv") || lower.endsWith(".tab") || lower.endsWith(".txt")) {
    return "tsv";
  }
  return "csv";
}

const BED_COLUMNS = [
  "chrom",
  "chromStart",
  "chromEnd",
  "name",
  "score",
  "strand",
  "thickStart",
  "thickEnd",
  "itemRgb",
  "blockCount",
  "blockSizes",
  "blockStarts",
];

const GTF_COLUMNS = [
  "seqname",
  "source",
  "feature",
  "start",
  "end",
  "score",
  "strand",
  "frame",
  "attribute",
];

function computeColumnStats(
  columns: string[],
  rows: string[][]
): DataGridColumnStats[] {
  return columns.map((name, colIdx) => {
    let nonNull = 0;
    let nullCount = 0;
    let numericCount = 0;
    let boolCount = 0;
    let finiteNumericCount = 0;
    let sum = 0;
    let minVal = Number.POSITIVE_INFINITY;
    let maxVal = Number.NEGATIVE_INFINITY;
    const unique = new Set<string>();

    for (const r of rows) {
      const val = (r[colIdx] ?? "").trim();
      if (isMissingValue(val)) {
        nullCount++;
        continue;
      }
      nonNull++;
      if (unique.size < 10000) unique.add(val);
      const lower = val.toLowerCase();
      if (lower === "true" || lower === "false") {
        boolCount++;
      }
      const num = parseNumericAware(val);
      if (num !== null) {
        numericCount++;
        if (Number.isFinite(num)) {
          finiteNumericCount++;
          sum += num;
          if (num < minVal) minVal = num;
          if (num > maxVal) maxVal = num;
        }
      }
    }

    let dtype: DataGridColumnStats["dtype"] = "string";
    if (nonNull > 0 && numericCount === nonNull) {
      dtype = "numeric";
    } else if (nonNull > 0 && boolCount === nonNull) {
      dtype = "boolean";
    }

    const stat: DataGridColumnStats = {
      name,
      dtype,
      nonNullCount: nonNull,
      nullCount,
      uniqueCount: unique.size,
    };
    if (dtype === "numeric" && finiteNumericCount > 0) {
      stat.min = minVal;
      stat.max = maxVal;
      stat.mean = Number((sum / finiteNumericCount).toFixed(6));
    }
    return stat;
  });
}

export function parseTabularData(
  content: string,
  filename: string,
  opts: DataGridOptions = {}
): DataGridPage {
  const format = detectFormat(filename);
  const rowOffset = Math.max(0, Math.floor(opts.rowOffset ?? 0));
  const rowLimit = Math.max(1, Math.min(1000, Math.floor(opts.rowLimit ?? 100)));
  const colOffset = Math.max(0, Math.floor(opts.colOffset ?? 0));
  const colLimit = Math.max(1, Math.min(200, Math.floor(opts.colLimit ?? 50)));

  let allColumns: string[] = [];
  let dataRows: string[][] = [];
  const metadataHeaders: string[] = [];

  if (format === "vcf") {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      if (line.startsWith("##")) {
        metadataHeaders.push(line);
        continue;
      }
      if (line.startsWith("#CHROM") || line.startsWith("#chrom")) {
        allColumns = line.slice(1).split("\t").map((c) => c.trim());
        continue;
      }
      if (line.startsWith("#")) continue;
      dataRows.push(line.split("\t"));
    }
    if (allColumns.length === 0 && dataRows.length > 0) {
      const width = dataRows[0]!.length;
      const defaults = ["CHROM", "POS", "ID", "REF", "ALT", "QUAL", "FILTER", "INFO", "FORMAT"];
      allColumns = Array.from({ length: width }, (_, i) => defaults[i] ?? `SAMPLE_${i - 8}`);
    }
  } else if (format === "bed") {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (
        trimmed.startsWith("#") ||
        trimmed.startsWith("track ") ||
        trimmed.startsWith("browser ")
      ) {
        metadataHeaders.push(line);
        continue;
      }
      dataRows.push(trimmed.split(/\t/));
    }
    const maxCols = dataRows.reduce((acc, r) => Math.max(acc, r.length), 3);
    allColumns = Array.from(
      { length: maxCols },
      (_, i) => BED_COLUMNS[i] ?? `col_${i + 1}`
    );
  } else if (format === "gtf") {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith("#")) {
        metadataHeaders.push(line);
        continue;
      }
      dataRows.push(trimmed.split("\t"));
    }
    allColumns = GTF_COLUMNS.slice();
  } else {
    const delimiter = format === "tsv" ? "\t" : ",";
    const parsed = parseRfc4180(content, delimiter);
    if (parsed.length > 0) {
      allColumns = parsed[0]!.map((c, idx) => c.trim() || `col_${idx + 1}`);
      dataRows = parsed.slice(1);
    }
  }

  // Normalize row lengths to allColumns.length
  const totalCols = allColumns.length;
  const normalizedRows = dataRows.map((r) => {
    if (r.length === totalCols) return r;
    if (r.length > totalCols) return r.slice(0, totalCols);
    return [...r, ...new Array<string>(totalCols - r.length).fill("")];
  });

  const totalRows = normalizedRows.length;

  // Search filter
  const search = opts.search?.trim().toLowerCase() ?? "";
  const filtered = search
    ? normalizedRows.filter((row) =>
        row.some((cell) => cell.toLowerCase().includes(search))
      )
    : normalizedRows;

  // NA/NaN/Inf-aware numeric or lexicographic sort
  if (opts.sortBy) {
    const sortIdx = allColumns.indexOf(opts.sortBy);
    if (sortIdx >= 0) {
      const dir = opts.sortDir === "desc" ? -1 : 1;
      // Determine if column is predominantly numeric
      let nonEmpty = 0;
      let numericHits = 0;
      for (const r of filtered) {
        const v = r[sortIdx] ?? "";
        if (!isMissingValue(v)) {
          nonEmpty++;
          if (parseNumericAware(v) !== null) numericHits++;
        }
      }
      const isNumCol = nonEmpty > 0 && numericHits === nonEmpty;

      filtered.sort((rowA, rowB) => {
        const aRaw = rowA[sortIdx] ?? "";
        const bRaw = rowB[sortIdx] ?? "";
        const aMissing = isMissingValue(aRaw);
        const bMissing = isMissingValue(bRaw);
        // Always sort missing/NA/NaN to the bottom regardless of sort direction
        if (aMissing && bMissing) return 0;
        if (aMissing) return 1;
        if (bMissing) return -1;

        if (isNumCol) {
          const aNum = parseNumericAware(aRaw);
          const bNum = parseNumericAware(bRaw);
          const aNan = aNum === null || Number.isNaN(aNum);
          const bNan = bNum === null || Number.isNaN(bNum);
          if (aNan && bNan) return 0;
          if (aNan) return 1;
          if (bNan) return -1;
          if (aNum === bNum) return 0;
          return (aNum < bNum ? -1 : 1) * dir;
        }
        return aRaw.localeCompare(bRaw) * dir;
      });
    }
  }

  const pageCols = allColumns.slice(colOffset, colOffset + colLimit);
  const pageRows = filtered
    .slice(rowOffset, rowOffset + rowLimit)
    .map((r) => r.slice(colOffset, colOffset + colLimit));

  const pageColStats = computeColumnStats(
    pageCols,
    filtered.map((r) => r.slice(colOffset, colOffset + colLimit))
  );

  return {
    format,
    columns: pageCols,
    totalColumns: totalCols,
    colOffset,
    colLimit,
    rows: pageRows,
    totalRows,
    filteredRows: filtered.length,
    rowOffset,
    rowLimit,
    columnStats: pageColStats,
    ...(metadataHeaders.length > 0 ? { metadataHeaders } : {}),
  };
}
