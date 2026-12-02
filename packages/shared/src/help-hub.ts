// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface HelpEntry {
  id: string;
  domainId: string;
  symbol: string;
  title: string;
  summary: string;
  snippet: string;
  keywords: string[];
}

export interface HelpDomain {
  id: string;
  title: string;
  track: string;
  canonicalUrl: string;
  keywords: string[];
  entries: HelpEntry[];
}

export const HELP_DOMAINS: readonly HelpDomain[] = [
  {
    id: "r-language",
    title: "R Language & Tidyverse",
    track: "Statistical & Data Science",
    canonicalUrl: "https://cran.r-project.org/manuals.html",
    keywords: [
      "r",
      "lm",
      "glm",
      "t.test",
      "fisher.test",
      "chisq.test",
      "dplyr",
      "ggplot",
      "ggplot2",
      "tidyr",
      "mutate",
      "filter",
      "summarize",
      "tibble",
      "renv",
    ],
    entries: [
      {
        id: "r-dplyr-pipe",
        domainId: "r-language",
        symbol: "dplyr::summarize",
        title: "Grouped Summary Pipeline (dplyr)",
        summary: "Filter, mutate, and summarize grouped tables using native R pipe |>.",
        snippet: `df |>
  dplyr::filter(!is.na(value)) |>
  dplyr::group_by(group) |>
  dplyr::summarize(n = dplyr::n(), mean = mean(value), sd = sd(value), .groups = "drop")`,
        keywords: ["dplyr", "filter", "mutate", "summarize", "group_by"],
      },
      {
        id: "r-ggplot2",
        domainId: "r-language",
        symbol: "ggplot2::ggplot",
        title: "Publication Scatter & Regression Plot",
        summary: "Build layered graphics with linear trend and 95% confidence band.",
        snippet: `library(ggplot2)
ggplot(df, aes(x = x, y = y, color = group)) +
  geom_point(alpha = 0.8) +
  geom_smooth(method = "lm", se = TRUE) +
  theme_minimal()`,
        keywords: ["ggplot", "ggplot2", "plot", "lm"],
      },
    ],
  },
  {
    id: "cran-packages",
    title: "CRAN Biostatistics & Omics Index",
    track: "Statistical & Data Science",
    canonicalUrl: "https://cran.r-project.org/web/views/ClinicalTrials.html",
    keywords: [
      "cran",
      "survival",
      "survfit",
      "coxph",
      "gtsummary",
      "tbl_summary",
      "irr",
      "kappa2",
      "kripp.alpha",
      "kappam.fleiss",
      "lme4",
      "deseq2",
      "rcy3",
      "rsqlite",
    ],
    entries: [
      {
        id: "cran-survival",
        domainId: "cran-packages",
        symbol: "survival::coxph",
        title: "Kaplan-Meier & Cox Proportional Hazards",
        summary: "Fit time-to-event survival curves and Cox PH models on CDISC ADTTE data.",
        snippet: `library(survival)
fit <- survfit(Surv(time, status) ~ arm, data = adtte)
cox <- coxph(Surv(time, status) ~ arm + age, data = adtte)
summary(cox)`,
        keywords: ["survival", "survfit", "coxph", "kaplan-meier"],
      },
      {
        id: "cran-irr",
        domainId: "cran-packages",
        symbol: "irr::kripp.alpha",
        title: "Inter-Rater Reliability (Kappa & Alpha)",
        summary: "Compute Cohen's Kappa, Fleiss' Kappa, and Krippendorff's Alpha.",
        snippet: `library(irr)
kappa2(ratings[, 1:2])
kripp.alpha(t(as.matrix(ratings)), method = "nominal")`,
        keywords: ["irr", "kappa2", "kripp.alpha", "kappam.fleiss"],
      },
    ],
  },
  {
    id: "python-core",
    title: "Python 3 Core Language",
    track: "Statistical & Data Science",
    canonicalUrl: "https://docs.python.org/3/",
    keywords: [
      "python",
      "dataclass",
      "dataclasses",
      "pathlib",
      "Path",
      "typing",
      "asyncio",
      "json",
      "sqlite3",
      "subprocess",
      "venv",
    ],
    entries: [
      {
        id: "py-pathlib-json",
        domainId: "python-core",
        symbol: "pathlib.Path",
        title: "Safe File I/O with pathlib & json",
        summary: "Read and write UTF-8 structured JSON manifests reproducibly.",
        snippet: `from pathlib import Path
import json

data = json.loads(Path("manifest.json").read_text(encoding="utf-8"))
print(len(data))`,
        keywords: ["pathlib", "Path", "json", "python"],
      },
      {
        id: "py-sqlite3",
        domainId: "python-core",
        symbol: "sqlite3.connect",
        title: "Embedded SQLite Querying",
        summary: "Query local SQLite databases with parameterized statements.",
        snippet: `import sqlite3
with sqlite3.connect("study.sqlite") as conn:
    rows = conn.execute("SELECT * FROM cohort WHERE arm = ?", ("treatment",)).fetchall()`,
        keywords: ["sqlite3", "sql", "database"],
      },
    ],
  },
  {
    id: "python-libs",
    title: "Python Scientific Stack (NumPy, Pandas, SciPy, Scanpy, BioPython)",
    track: "Statistical & Data Science",
    canonicalUrl: "https://scipy.org/",
    keywords: [
      "numpy",
      "np",
      "pandas",
      "pd",
      "read_csv",
      "DataFrame",
      "scipy",
      "fisher_exact",
      "chi2_contingency",
      "matplotlib",
      "plt",
      "scanpy",
      "sc",
      "biopython",
      "SeqIO",
      "Seq",
    ],
    entries: [
      {
        id: "py-pandas-scipy",
        domainId: "python-libs",
        symbol: "scipy.stats.fisher_exact",
        title: "Pandas DataFrame & SciPy Exact Tests",
        summary: "Load tabular data and run two-sided Fisher's exact test.",
        snippet: `import pandas as pd
from scipy.stats import fisher_exact

df = pd.read_csv("cohort.csv")
odds, pval = fisher_exact([[12, 3], [4, 15]])
print(f"OR={odds:.2f}, p={pval:.4g}")`,
        keywords: ["pandas", "pd", "read_csv", "scipy", "fisher_exact", "DataFrame"],
      },
      {
        id: "py-scanpy",
        domainId: "python-libs",
        symbol: "scanpy.pp.normalize_total",
        title: "Single-Cell RNA-Seq Preprocessing (Scanpy)",
        summary: "Normalize, log1p-transform, and compute UMAP embeddings on AnnData.",
        snippet: `import scanpy as sc
sc.pp.normalize_total(adata, target_sum=1e4)
sc.pp.log1p(adata)
sc.pp.pca(adata)
sc.pp.neighbors(adata)
sc.tl.umap(adata)`,
        keywords: ["scanpy", "sc", "anndata", "umap"],
      },
    ],
  },
  {
    id: "galaxy",
    title: "Galaxy Workflows & BioBlend API",
    track: "Bioinformatics & Networks",
    canonicalUrl: "https://docs.galaxyproject.org/",
    keywords: [
      "galaxy",
      "bioblend",
      "GalaxyInstance",
      "arekyer",
      "history",
      "workflow",
      "dataset",
      "invocation",
      "planemo",
    ],
    entries: [
      {
        id: "galaxy-bioblend",
        domainId: "galaxy",
        symbol: "bioblend.galaxy.GalaxyInstance",
        title: "List Galaxy Histories via BioBlend",
        summary: "Authenticate with GALAXY_API_KEY and enumerate histories.",
        snippet: `import os
from bioblend.galaxy import GalaxyInstance

gi = GalaxyInstance(url="https://usegalaxy.org", key=os.environ["GALAXY_API_KEY"])
for h in gi.histories.get_histories()[:5]:
    print(h["id"], h["name"])`,
        keywords: ["galaxy", "bioblend", "GalaxyInstance", "history", "arekyer"],
      },
    ],
  },
  {
    id: "cytoscape",
    title: "Cytoscape Desktop, CyREST & CX2 Specification",
    track: "Bioinformatics & Networks",
    canonicalUrl: "https://manual.cytoscape.org/",
    keywords: [
      "cytoscape",
      "cyrest",
      "cx2",
      "graphml",
      "suid",
      "ndex",
      "network",
      "force-directed",
      "styles",
    ],
    entries: [
      {
        id: "cytoscape-cx2",
        domainId: "cytoscape",
        symbol: "CX2",
        title: "Cytoscape Exchange 2.0 (CX2) Aspect Format",
        summary: "Standard NDEx/Cytoscape JSON array of aspects (nodes, edges, attributes).",
        snippet: `[
  { "CXVersion": "2.0", "hasFragments": false },
  { "nodes": [{ "id": 1, "x": 100, "y": 100, "v": { "name": "TP53" } }] },
  { "edges": [] },
  { "status": [{ "error": "", "success": true }] }
]`,
        keywords: ["cytoscape", "cx2", "ndex", "graphml", "network"],
      },
    ],
  },
  {
    id: "markdown-quarto",
    title: "Markdown, Pandoc Spans & Quarto Publishing",
    track: "Authoring & Web Technologies",
    canonicalUrl: "https://quarto.org/docs/authoring/markdown-basics.html",
    keywords: [
      "markdown",
      "pandoc",
      "quarto",
      "qmd",
      "qual",
      "span",
      "frontmatter",
      "citation",
      "revealjs",
      "typst",
      "beamer",
      "tbl",
      "fig",
    ],
    entries: [
      {
        id: "quarto-chunk-opts",
        domainId: "markdown-quarto",
        symbol: "#| label",
        title: "Quarto Cross-Referenced Figure Chunk",
        summary: "Use hash-pipe YAML options for reproducible figures and citations.",
        snippet: `\`\`\`{r}
#| label: fig-scatter
#| fig-cap: "Observed versus predicted response."
#| echo: false
plot(cars)
\`\`\``,
        keywords: ["quarto", "qmd", "fig", "tbl", "frontmatter"],
      },
      {
        id: "quarto-qual-span",
        domainId: "markdown-quarto",
        symbol: "{.qual}",
        title: "Lossless Qualitative Coding Span",
        summary: "Annotate prose inline using Pandoc bracketed spans with .qual class.",
        snippet: `[Patient reported improved sleep quality after week 4.]{.qual id="q-1a2b3c4d" code="efficacy" coder="rater1"}`,
        keywords: ["qual", "span", "pandoc", "markdown"],
      },
    ],
  },
  {
    id: "html5",
    title: "Modern HTML5 & Accessible Top-Layer UI",
    track: "Authoring & Web Technologies",
    canonicalUrl: "https://developer.mozilla.org/en-US/docs/Web/HTML",
    keywords: [
      "html",
      "html5",
      "dialog",
      "showModal",
      "popover",
      "figure",
      "figcaption",
      "details",
      "summary",
      "aria",
      "inert",
    ],
    entries: [
      {
        id: "html5-dialog",
        domainId: "html5",
        symbol: "HTMLDialogElement.showModal",
        title: "Accessible Native Modal Dialog",
        summary: "Use <dialog> with showModal() for built-in Escape closing and inert backdrop.",
        snippet: `<dialog id="inspector">
  <h2>Data Inspector</h2>
  <form method="dialog"><button>Close</button></form>
</dialog>`,
        keywords: ["html5", "dialog", "showModal", "aria", "inert"],
      },
    ],
  },
  {
    id: "css3",
    title: "Modern CSS3, Dark Mode & Reduced Motion",
    track: "Authoring & Web Technologies",
    canonicalUrl: "https://developer.mozilla.org/en-US/docs/Web/CSS",
    keywords: [
      "css",
      "css3",
      "grid",
      "flexbox",
      "prefers-color-scheme",
      "prefers-reduced-motion",
      "color-scheme",
      "tabular-nums",
      "nord",
    ],
    entries: [
      {
        id: "css3-reduced-motion",
        domainId: "css3",
        symbol: "prefers-reduced-motion",
        title: "Respect Reduced Motion & Tabular Numerals",
        summary: "Ensure accessible motion and aligned numeric columns in data tables.",
        snippet: `.metric-cell {
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: 0.01ms !important; }
}`,
        keywords: ["css3", "prefers-reduced-motion", "tabular-nums", "color-scheme"],
      },
    ],
  },
  {
    id: "typescript",
    title: "TypeScript Language & Plugin Authoring",
    track: "Authoring & Web Technologies",
    canonicalUrl: "https://www.typescriptlang.org/docs/",
    keywords: [
      "typescript",
      "ts",
      "interface",
      "type",
      "readonly",
      "generic",
      "Record",
      "Promise",
      "async",
      "plugin",
    ],
    entries: [
      {
        id: "ts-plugin",
        domainId: "typescript",
        symbol: "interface",
        title: "Typed Plugin Hook Definition",
        summary: "Author strongly-typed Imladris extensions with readonly interfaces.",
        snippet: `export interface ImladrisPlugin {
  readonly id: string;
  activate(ctx: { registerCommand(name: string, fn: () => void): void }): Promise<void>;
}`,
        keywords: ["typescript", "ts", "interface", "plugin", "Promise"],
      },
    ],
  },
  {
    id: "bash-linux",
    title: "Bash & Linux Systems Scripting",
    track: "Systems & Automation",
    canonicalUrl: "https://www.gnu.org/software/bash/manual/",
    keywords: [
      "bash",
      "sh",
      "shell",
      "awk",
      "sed",
      "grep",
      "find",
      "xargs",
      "tar",
      "sha256sum",
      "chmod",
      "pipefail",
      "curl",
    ],
    entries: [
      {
        id: "bash-strict",
        domainId: "bash-linux",
        symbol: "set -euo pipefail",
        title: "Strict Mode & SHA-256 Verification",
        summary: "Fail fast in reproducible bioinformatics shell scripts and verify checksums.",
        snippet: `#!/usr/bin/env bash
set -euo pipefail
sha256sum -c checksums.sha256`,
        keywords: ["bash", "pipefail", "sha256sum", "shell"],
      },
    ],
  },
];

export function searchHelpEntries(
  query: string,
  domainId?: string
): HelpEntry[] {
  const q = query.trim().toLowerCase();
  const domains = domainId
    ? HELP_DOMAINS.filter((d) => d.id === domainId)
    : HELP_DOMAINS;

  const allEntries = domains.flatMap((d) => d.entries);
  if (!q) return allEntries;

  return allEntries.filter((entry) => {
    const domain = HELP_DOMAINS.find((d) => d.id === entry.domainId);
    return (
      entry.symbol.toLowerCase().includes(q) ||
      entry.title.toLowerCase().includes(q) ||
      entry.summary.toLowerCase().includes(q) ||
      entry.keywords.some((k) => k.toLowerCase().includes(q)) ||
      (domain?.title.toLowerCase().includes(q) ?? false) ||
      (domain?.keywords.some((k) => k.toLowerCase().includes(q)) ?? false)
    );
  });
}

export function lookupHelpSymbol(symbol: string): {
  domain: HelpDomain;
  entry?: HelpEntry;
} | null {
  const sym = symbol.trim().replace(/^\?/, "").toLowerCase();
  if (!sym) return null;

  // 1. Exact entry symbol or keyword match
  for (const d of HELP_DOMAINS) {
    for (const e of d.entries) {
      if (
        e.symbol.toLowerCase() === sym ||
        e.keywords.some((k) => k.toLowerCase() === sym)
      ) {
        return { domain: d, entry: e };
      }
    }
  }

  // 2. Exact domain keyword match
  for (const d of HELP_DOMAINS) {
    if (d.keywords.some((k) => k.toLowerCase() === sym)) {
      return { domain: d, entry: d.entries[0] };
    }
  }

  // 3. Substring match on entries or domains
  for (const d of HELP_DOMAINS) {
    for (const e of d.entries) {
      if (
        e.symbol.toLowerCase().includes(sym) ||
        e.title.toLowerCase().includes(sym) ||
        e.keywords.some((k) => k.toLowerCase().includes(sym) || sym.includes(k.toLowerCase()))
      ) {
        return { domain: d, entry: e };
      }
    }
    if (
      d.id.toLowerCase().includes(sym) ||
      d.title.toLowerCase().includes(sym) ||
      d.keywords.some((k) => k.toLowerCase().includes(sym) || sym.includes(k.toLowerCase()))
    ) {
      return { domain: d, entry: d.entries[0] };
    }
  }

  return null;
}
