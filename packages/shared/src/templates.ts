// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface PublisherTemplate {
  id: string;
  name: string;
  publisher: string;
  documentClass: string;
  classOptions: string;
  layoutSummary: string;
  description: string;
  defaultCitationId: string;
  suggestedFilename: string;
  extraPackages: string;
  frontmatterMacro: string;
  bodySections: string;
}

export interface CitationStyleInfo {
  id: string;
  name: string;
  category: string;
  exampleInText: string;
  description: string;
  preambleTex: string;
  citeCommand: string;
  bibliographyTex: string;
  usesBiblatex: boolean;
}

export interface PresentationTemplate {
  id: string;
  title: string;
  category: "beamer" | "markdown" | "quarto" | "typescript" | "typst";
  description: string;
  suggestedFilename: string;
  content: string;
}

export const PUBLISHER_TEMPLATES: readonly PublisherTemplate[] = [
  {
    id: "ieee",
    name: "IEEE Transactions & Conference",
    publisher: "IEEE",
    documentClass: "IEEEtran",
    classOptions: "journal",
    layoutSummary: "Two-column · Letter",
    description:
      "Standard IEEEtran layout for IEEE journals, Transactions, and conference proceedings.",
    defaultCitationId: "ieee",
    suggestedFilename: "ieee_manuscript.tex",
    extraPackages:
      "\\usepackage{amsmath,amssymb,amsfonts}\n\\usepackage[version=4]{mhchem}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{algorithm}\n\\usepackage{algorithmic}\n\\usepackage{textcomp}",
    frontmatterMacro:
      "\\title{%TITLE%}\n\\author{%AUTHOR%\n  \\thanks{Department of Research, Institution Name. Email: author@institution.edu}}\n\\maketitle",
    bodySections:
      "\\begin{abstract}\nConcise summary of the problem, methodology, key quantitative findings, and significance.\n\\end{abstract}\n\n\\begin{IEEEkeywords}\nScientific computing, reproducible research, statistical modeling.\n\\end{IEEEkeywords}\n\n\\section{Introduction}\n\\IEEEPARstart{S}{cientific} manuscripts in IEEE venues follow a structured two-column format. Prior work established the baseline methodology %CITE%.\n\n\\section{Methodology}\nWe formulate the objective function as:\n\\begin{equation}\n  \\mathcal{L}(\\theta) = \\frac{1}{N}\\sum_{i=1}^{N} \\ell(f_\\theta(x_i), y_i) + \\lambda \\|\\theta\\|_2^2\n\\end{equation}\n\n\\section{Experimental Results}\nTable~\\ref{tab:ieee_results} summarizes the benchmark comparison across cohorts.\n\\begin{table}[htbp]\n  \\caption{Benchmark Summary}\n  \\label{tab:ieee_results}\n  \\centering\n  \\begin{tabular}{lcc}\n    \\toprule\n    Model & Accuracy (\\%) & F1 Score \\\\\n    \\midrule\n    Baseline & 88.4 & 0.87 \\\\\n    Proposed & \\textbf{94.2} & \\textbf{0.93} \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}\n\n\\section{Conclusion}\nWe demonstrated consistent improvements over existing baselines and outlined future directions.",
  },
  {
    id: "acm",
    name: "ACM Proceedings & Journals (acmart)",
    publisher: "ACM",
    documentClass: "acmart",
    classOptions: "sigconf",
    layoutSummary: "Two-column · SIGCONF",
    description:
      "Official ACM Master Article Template (acmart) with CCS concepts and ACM Reference Format.",
    defaultCitationId: "acm",
    suggestedFilename: "acm_manuscript.tex",
    extraPackages:
      "\\usepackage{booktabs}\n\\usepackage{amsmath,amssymb}\n\\usepackage[version=4]{mhchem}\n\\usepackage{graphicx}",
    frontmatterMacro:
      "\\title{%TITLE%}\n\\author{%AUTHOR%}\n\\affiliation{%\n  \\institution{Research Institute}\n  \\city{City}\n  \\country{Country}\n}\n\\email{author@institution.edu}",
    bodySections:
      "\\begin{abstract}\nA clear and concise summary of the contribution, evaluation, and impact.\n\\end{abstract}\n\n\\begin{CCSXML}\n<ccs2012>\n  <concept>\n    <concept_id>10010147.10010257</concept_id>\n    <concept_desc>Computing methodologies~Machine learning</concept_desc>\n    <concept_significance>500</concept_significance>\n  </concept>\n</ccs2012>\n\\end{CCSXML}\n\\ccsdesc[500]{Computing methodologies~Machine learning}\n\\keywords{ACM, reproducible science, empirical evaluation}\n\n\\maketitle\n\n\\section{Introduction}\nModern computational research benefits from transparent, reproducible workflows %CITE%.\n\n\\section{System Design}\nDescribe architecture, formal guarantees, and implementation choices.\n\n\\section{Evaluation}\n\\begin{equation}\n  \\text{Speedup} = \\frac{T_{\\text{baseline}}}{T_{\\text{proposed}}}\n\\end{equation}\n\n\\section{Conclusion}\nSummarize the main findings and artifacts.",
  },
  {
    id: "springer_lncs",
    name: "Springer Lecture Notes in CS (LNCS)",
    publisher: "Springer",
    documentClass: "llncs",
    classOptions: "runningheads",
    layoutSummary: "Single-column · LNCS",
    description:
      "Springer LNCS (llncs) format used across computer science conferences and workshops.",
    defaultCitationId: "splncs04",
    suggestedFilename: "lncs_manuscript.tex",
    extraPackages:
      "\\usepackage[T1]{fontenc}\n\\usepackage{graphicx}\n\\usepackage{amsmath,amssymb}\n\\usepackage[version=4]{mhchem}\n\\usepackage{booktabs}",
    frontmatterMacro:
      "\\title{%TITLE%}\n\\author{%AUTHOR%\\orcidID{0000-0000-0000-0000}}\n\\authorrunning{%AUTHOR%}\n\\institute{Department of Computer Science, University Name \\\\\n\\email{author@university.edu}}\n\\maketitle",
    bodySections:
      "\\begin{abstract}\nThe abstract should briefly summarize the contents of the paper in 150--250 words.\n\\keywords{First keyword \\and Second keyword \\and Third keyword.}\n\\end{abstract}\n\n\\section{Introduction}\nSpringer LNCS manuscripts use a clean single-column layout with numbered citations %CITE%.\n\n\\section{Preliminaries and Method}\n\\begin{equation}\n  E = mc^2\n\\end{equation}\n\n\\section{Experiments and Discussion}\nPresent empirical validation, ablation studies, and error analysis.\n\n\\section{Conclusion}\nConcluding remarks and future work.",
  },
  {
    id: "elsevier",
    name: "Elsevier Journal Article (elsarticle)",
    publisher: "Elsevier",
    documentClass: "elsarticle",
    classOptions: "preprint,12pt",
    layoutSummary: "Single-column · Preprint",
    description:
      "Official Elsevier elsarticle template with frontmatter, highlights, and Elsevier bibliography support.",
    defaultCitationId: "elsarticle-num",
    suggestedFilename: "elsevier_manuscript.tex",
    extraPackages:
      "\\usepackage{amsmath,amssymb}\n\\usepackage[version=4]{mhchem}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{lineno}",
    frontmatterMacro:
      "\\begin{frontmatter}\n\\title{%TITLE%}\n\\author[inst1]{%AUTHOR%}\n\\affiliation[inst1]{organization={Department of Sciences, University}, city={City}, country={Country}}\n\n\\begin{abstract}\nProvide a structured summary of background, methods, results, and conclusions.\n\\end{abstract}\n\n\\begin{keyword}\nElsevier \\sep Scientific article \\sep Empirical analysis\n\\end{keyword}\n\\end{frontmatter}",
    bodySections:
      "\\linenumbers\n\n\\section{Introduction}\nState the objectives of the work and provide an adequate background, citing relevant literature %CITE%.\n\n\\section{Material and Methods}\nProvide sufficient detail to allow the work to be reproduced by an independent researcher.\n\n\\section{Results}\nResults should be clear and concise.\n\\begin{equation}\n  y_i = \\beta_0 + \\beta_1 x_i + \\varepsilon_i, \\quad \\varepsilon_i \\sim \\mathcal{N}(0, \\sigma^2)\n\\end{equation}\n\n\\section{Discussion}\nExplore the significance of the results of the work, not repeat them.\n\n\\section{Conclusions}\nThe main conclusions of the study may be presented in a short Conclusions section.",
  },
  {
    id: "nature",
    name: "Nature / Springer Nature Portfolio",
    publisher: "Nature Portfolio",
    documentClass: "article",
    classOptions: "11pt,a4paper",
    layoutSummary: "Single-column · Nature Style",
    description:
      "Manuscript layout tailored for Nature, Nature Methods, and Springer Nature submissions.",
    defaultCitationId: "nature",
    suggestedFilename: "nature_manuscript.tex",
    extraPackages:
      "\\usepackage[margin=2.2cm]{geometry}\n\\usepackage{amsmath,amssymb,mhchem}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{setspace}\n\\onehalfspacing",
    frontmatterMacro:
      "\\title{\\textbf{%TITLE%}}\n\\author{%AUTHOR%$^{1,*}$ \\\\\n\\small $^{1}$Institute for Advanced Research \\\\\n\\small $^{*}$Correspondence: author@institute.org}\n\\date{}\n\\maketitle",
    bodySections:
      "\\begin{abstract}\nA concise, referenced summary (150--200 words) stating the biological or physical problem, principal findings, and broader implications.\n\\end{abstract}\n\n\\section*{Introduction}\nIntroduce the scientific question and context for a broad multidisciplinary readership %CITE%.\n\n\\section*{Results}\nPresent key experimental and computational findings with statistical rigor.\n\\begin{equation}\n  \\Delta G = \\Delta H - T\\Delta S\n\\end{equation}\n\n\\section*{Discussion}\nInterpret the results in the context of prior work and highlight limitations.\n\n\\section*{Methods}\nDetail protocols, datasets, software versions, and statistical tests.",
  },
  {
    id: "plos",
    name: "PLOS ONE / PLOS Journals",
    publisher: "PLOS",
    documentClass: "article",
    classOptions: "10pt,letterpaper",
    layoutSummary: "Single-column · Line-numbered",
    description:
      "Open-access PLOS submission format with line numbering, Author Summary, and Vancouver-style references.",
    defaultCitationId: "vancouver",
    suggestedFilename: "plos_manuscript.tex",
    extraPackages:
      "\\usepackage[top=0.85in,left=1.25in,footskip=0.75in]{geometry}\n\\usepackage{amsmath,amssymb}\n\\usepackage[version=4]{mhchem}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{lineno}\n\\usepackage{setspace}\n\\doublespacing",
    frontmatterMacro:
      "\\title{%TITLE%}\n\\author{%AUTHOR%$^{1*}$ \\\\\n\\small $^{1}$Department of Quantitative Biology, University \\\\\n\\small $^{*}$Corresponding author: author@university.edu}\n\\date{}\n\\maketitle\n\\linenumbers",
    bodySections:
      "\\section*{Abstract}\nSummarize the background, methodology, principal findings, and conclusions (up to 300 words).\n\n\\section*{Author Summary}\nWrite a brief non-technical summary explaining why this research matters.\n\n\\section*{Introduction}\nProvide context and hypotheses tested in this study %CITE%.\n\n\\section*{Materials and Methods}\nDescribe study design, ethics approvals, data availability, and statistical analysis.\n\n\\section*{Results}\n\\begin{equation}\n  p = \\frac{1}{1 + e^{-(\\beta_0 + \\beta_1 x)}}\n\\end{equation}\n\n\\section*{Discussion}\nDiscuss implications, limitations, and future directions.",
  },
  {
    id: "aps",
    name: "APS Physical Review (REVTeX 4.2)",
    publisher: "American Physical Society",
    documentClass: "revtex4-2",
    classOptions: "aps,prl,twocolumn,superscriptaddress",
    layoutSummary: "Two-column · PRL / PhysRev",
    description:
      "Official REVTeX 4.2 template for Physical Review Letters, Phys. Rev. A-E, and APS journals.",
    defaultCitationId: "aps",
    suggestedFilename: "aps_manuscript.tex",
    extraPackages:
      "\\usepackage{amsmath,amssymb}\n\\usepackage[version=4]{mhchem}\n\\usepackage{graphicx}\n\\usepackage{bm}\n\\usepackage{booktabs}",
    frontmatterMacro:
      "\\title{%TITLE%}\n\\author{%AUTHOR%}\n\\email{author@physics.edu}\n\\affiliation{Department of Physics, Research University}\n\\date{\\today}",
    bodySections:
      "\\begin{abstract}\nConcise summary of the physical phenomenon, theoretical or experimental approach, and main result.\n\\end{abstract}\n\n\\maketitle\n\n\\section{Introduction}\nRecent advances in quantum and statistical physics motivate this investigation %CITE%.\n\n\\section{Theory and Experiment}\nThe Hamiltonian of the coupled system is given by\n\\begin{equation}\n  \\hat{H} = \\sum_i \\hbar \\omega_i \\hat{a}_i^\\dagger \\hat{a}_i + \\sum_{i<j} g_{ij}(\\hat{a}_i^\\dagger \\hat{a}_j + \\text{h.c.})\n\\end{equation}\n\n\\section{Results and Discussion}\nAnalyze scaling behavior, uncertainties, and agreement with theory.\n\n\\begin{acknowledgments}\nWe thank the funding agencies and computing facilities that supported this work.\n\\end{acknowledgments}",
  },
  {
    id: "neurips",
    name: "NeurIPS Conference Paper",
    publisher: "NeurIPS",
    documentClass: "article",
    classOptions: "10pt",
    layoutSummary: "Single-column · 5.5in textwidth",
    description:
      "NeurIPS-style machine learning conference manuscript with 5.5in text block, microtype, and booktabs.",
    defaultCitationId: "apa",
    suggestedFilename: "neurips_manuscript.tex",
    extraPackages:
      "\\usepackage[T1]{fontenc}\n\\usepackage[letterpaper,textwidth=5.5in,textheight=9in]{geometry}\n\\usepackage{amsmath,amssymb,amsfonts}\n\\usepackage[version=4]{mhchem}\n\\usepackage{microtype}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{hyperref}",
    frontmatterMacro:
      "\\title{%TITLE%}\n\\author{%AUTHOR% \\\\\n  Machine Learning Lab, University \\\\\n  \\texttt{author@university.edu}}\n\\date{}\n\\maketitle",
    bodySections:
      "\\begin{abstract}\nSummarize the learning problem, theoretical or algorithmic contribution, and empirical results in one paragraph.\n\\end{abstract}\n\n\\section{Introduction}\nState the problem, motivation, and contributions clearly %CITE%.\n\n\\section{Method}\n\\begin{equation}\n  \\theta_{t+1} = \\theta_t - \\eta_t \\nabla_\\theta \\mathcal{L}(\\theta_t)\n\\end{equation}\n\n\\section{Experiments}\nReport mean and standard deviation across multiple random seeds.\n\n\\section{Conclusion and Broader Impact}\nSummarize findings, limitations, and societal considerations.",
  },
  {
    id: "icml",
    name: "ICML Conference Paper",
    publisher: "ICML",
    documentClass: "article",
    classOptions: "10pt,twocolumn",
    layoutSummary: "Two-column · ML Proceedings",
    description:
      "Two-column International Conference on Machine Learning (ICML) manuscript layout with algorithm support.",
    defaultCitationId: "apa",
    suggestedFilename: "icml_manuscript.tex",
    extraPackages:
      "\\usepackage[T1]{fontenc}\n\\usepackage[letterpaper,margin=0.75in]{geometry}\n\\usepackage{amsmath,amssymb,amsthm}\n\\usepackage[version=4]{mhchem}\n\\usepackage{microtype}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{algorithm}\n\\usepackage{algorithmic}\n\\usepackage{hyperref}",
    frontmatterMacro:
      "\\title{\\textbf{%TITLE%}}\n\\author{%AUTHOR% \\\\\n  AI Research Group \\\\\n  \\texttt{author@research.org}}\n\\date{}\n\\maketitle",
    bodySections:
      "\\begin{abstract}\nKeep abstracts to 4--6 sentences summarizing the core algorithmic advance and experimental validation.\n\\end{abstract}\n\n\\section{Introduction}\nIntroduce the learning setting and contrast with prior work %CITE%.\n\n\\section{Algorithm and Theoretical Analysis}\n\\begin{equation}\n  \\mathbb{E}[R(T)] \\le \\mathcal{O}(\\sqrt{T \\log K})\n\\end{equation}\n\n\\section{Empirical Evaluation}\nCompare against strong baselines on standard benchmarks.\n\n\\section{Conclusion}\nSummarize contributions and open questions.",
  },
  {
    id: "mdpi",
    name: "MDPI Open-Access Journal",
    publisher: "MDPI",
    documentClass: "article",
    classOptions: "11pt,a4paper",
    layoutSummary: "Single-column · A4 · Structured",
    description:
      "MDPI journal article template with structured sections, Author Contributions, and Conflicts of Interest.",
    defaultCitationId: "ieee",
    suggestedFilename: "mdpi_manuscript.tex",
    extraPackages:
      "\\usepackage[margin=2.0cm]{geometry}\n\\usepackage{amsmath,amssymb}\n\\usepackage[version=4]{mhchem}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{hyperref}",
    frontmatterMacro:
      "\\title{%TITLE%}\n\\author{%AUTHOR% $^{1,*}$ \\\\\n$^{1}$Department of Research, University; author@university.edu}\n\\date{}\n\\maketitle",
    bodySections:
      "\\begin{abstract}\nA single paragraph of about 200 words maximum summarizing background, methods, results, and conclusions.\n\\end{abstract}\n\n\\noindent\\textbf{Keywords:} keyword 1; keyword 2; keyword 3\n\n\\section{Introduction}\nPlace the study in a broad context and highlight why it is important %CITE%.\n\n\\section{Materials and Methods}\nDescribe materials, protocols, and statistical analyses in sufficient detail for replication.\n\n\\section{Results and Discussion}\n\\begin{equation}\n  R^2 = 1 - \\frac{\\sum_i (y_i - \\hat{y}_i)^2}{\\sum_i (y_i - \\bar{y})^2}\n\\end{equation}\n\n\\section{Conclusions}\nSummarize the main takeaways.\n\n\\vspace{6pt}\n\\noindent\\textbf{Author Contributions:} Conceptualization, Methodology, Writing.\n\n\\noindent\\textbf{Conflicts of Interest:} The authors declare no conflicts of interest.",
  },
];

export const CITATION_STYLES: readonly CitationStyleInfo[] = [
  {
    id: "ieee",
    name: "IEEE (Numeric Brackets [1])",
    category: "Numeric · Engineering / CS",
    exampleInText: "[1], [2]–[4]",
    description: "Standard IEEE numeric citation order-of-appearance style (IEEEtran.bst).",
    preambleTex: "\\usepackage{cite}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{IEEEtran}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "apa",
    name: "APA 7th Edition (Author–Year)",
    category: "Author–Year · Psychology / ML / Social Sciences",
    exampleInText: "(Author & Collaborator, 2026)",
    description: "Author–year parenthetical & narrative citations via natbib (apalike).",
    preambleTex: "\\usepackage[round,authoryear]{natbib}",
    citeCommand: "\\citep{example2026}",
    bibliographyTex: "\\bibliographystyle{apalike}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "nature",
    name: "Nature (Superscript Numeric)",
    category: "Superscript · Life & Physical Sciences",
    exampleInText: "text^1,2–4",
    description: "Superscript compressed numeric citations used by Nature Portfolio journals.",
    preambleTex: "\\usepackage[super,comma,sort&compress]{natbib}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{naturemag}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "science",
    name: "Science / AAAS (Numeric)",
    category: "Numeric · Multidisciplinary Science",
    exampleInText: "(1, 2)",
    description: "AAAS Science journal numeric reference style with compressed ranges.",
    preambleTex: "\\usepackage[super,sort&compress]{natbib}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{unsrtnat}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "acm",
    name: "ACM Reference Format",
    category: "Numeric / Author–Year · Computing",
    exampleInText: "[1] or (Author et al., 2026)",
    description: "Official ACM-Reference-Format BibTeX style for ACM conferences and journals.",
    preambleTex: "\\usepackage{natbib}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{ACM-Reference-Format}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "splncs04",
    name: "Springer LNCS (splncs04)",
    category: "Numeric · Springer CS",
    exampleInText: "[1]",
    description: "Springer Lecture Notes in Computer Science numeric reference style.",
    preambleTex: "\\usepackage{cite}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{splncs04}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "elsarticle-num",
    name: "Elsevier Numeric (elsarticle-num)",
    category: "Numeric · Elsevier Journals",
    exampleInText: "[1, 2]",
    description: "Elsevier standard numbered bibliography style with compressed ranges.",
    preambleTex: "\\usepackage[numbers,sort&compress]{natbib}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{elsarticle-num}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "vancouver",
    name: "Vancouver / ICMJE (Biomedical)",
    category: "Numeric · Medicine / PLOS / PubMed",
    exampleInText: "[1] or (1)",
    description: "ICMJE Vancouver numeric style used across biomedical and clinical journals.",
    preambleTex: "\\usepackage[numbers,sort&compress]{natbib}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{vancouver}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
  {
    id: "chicago",
    name: "Chicago Author–Date (BibLaTeX)",
    category: "Author–Date · Humanities & Social Sciences",
    exampleInText: "(Author 2026, 12)",
    description: "Chicago Manual of Style author–date format using BibLaTeX + Biber.",
    preambleTex:
      "\\usepackage[style=authoryear,backend=biber]{biblatex}\n\\addbibresource{%BIB%.bib}",
    citeCommand: "\\parencite{example2026}",
    bibliographyTex: "\\printbibliography",
    usesBiblatex: true,
  },
  {
    id: "aps",
    name: "APS / Physical Review (apsrev4-2)",
    category: "Numeric · Physics",
    exampleInText: "[1]",
    description: "American Physical Society apsrev4-2 style with DOI and eprint links.",
    preambleTex: "\\usepackage[numbers,sort&compress]{natbib}",
    citeCommand: "\\cite{example2026}",
    bibliographyTex: "\\bibliographystyle{apsrev4-2}\n\\bibliography{%BIB%}",
    usesBiblatex: false,
  },
];

export const PRESENTATION_TEMPLATES: readonly PresentationTemplate[] = [
  {
    id: "beamer-metropolis",
    title: "Metropolis Minimalist Beamer (.tex)",
    category: "beamer",
    description:
      "Clean 16:9 open-source Metropolis-style academic deck with progress bar, booktabs, and code listings.",
    suggestedFilename: "beamer_metropolis.tex",
    content: `% Open-source Metropolis-style Beamer presentation
\\documentclass[aspectratio=169,11pt]{beamer}

\\IfFileExists{beamerthememetropolis.sty}{
  \\usetheme{metropolis}
}{
  \\usetheme{Madrid}
  \\usecolortheme{whale}
}

\\usepackage{amsmath,amssymb,booktabs,graphicx}
\\usepackage{listings}

\\title{Reproducible Scientific Computing}
\\subtitle{Open-Source Methods \\& Quantitative Evaluation}
\\author{Researcher Name}
\\institute{Department of Computational Sciences}
\\date{\\today}

\\begin{document}

\\maketitle

\\begin{frame}{Outline}
  \\tableofcontents
\\end{frame}

\\section{Motivation}

\\begin{frame}{Research Problem}
  \\begin{itemize}
    \\item Complex experimental pipelines require end-to-end reproducibility.
    \\item Key hypothesis:
      \\[
        \\mathcal{L}(\\theta) = \\frac{1}{N}\\sum_{i=1}^{N} \\ell(f_\\theta(x_i), y_i) + \\lambda \\|\\theta\\|_2^2
      \\]
    \\item Evaluated across $n = 3$ independent cohorts.
  \\end{itemize}
\\end{frame}

\\section{Results}

\\begin{frame}{Quantitative Comparison}
  \\begin{table}
    \\centering
    \\begin{tabular}{lcc}
      \\toprule
      Method & Accuracy (\\%) & Runtime (s) \\\\
      \\midrule
      Baseline & 86.2 & 14.5 \\\\
      Proposed & \\textbf{93.8} & \\textbf{4.1} \\\\
      \\bottomrule
    \\end{tabular}
    \\caption{Benchmark results across validation splits.}
  \\end{table}
\\end{frame}

\\section{Conclusion}

\\begin{frame}{Key Takeaways}
  \\begin{enumerate}
    \\item Significant improvement in accuracy ($p < 0.001$).
    \\item $3.5\\times$ faster execution with deterministic lockfiles.
  \\end{enumerate}
\\end{frame}

\\end{document}
`,
  },
  {
    id: "beamer-defense",
    title: "Thesis Defense & Seminar Beamer (.tex)",
    category: "beamer",
    description:
      "Structured 16:9 Madrid/Whale Beamer deck with theorem blocks, two-column figure layout, and references.",
    suggestedFilename: "beamer_defense.tex",
    content: `% Scientific Thesis Defense & Seminar Beamer Template
\\documentclass[aspectratio=169,11pt]{beamer}

\\usetheme{Madrid}
\\usecolortheme{whale}
\\usefonttheme{professionalfonts}

\\usepackage{amsmath,amssymb,amsthm,booktabs,graphicx}

\\title[Thesis Defense]{Multi-Scale Modeling of Complex Biological Systems}
\\author{Candidate Name}
\\institute[University]{Faculty of Science · Doctoral Defense}
\\date{\\today}

\\begin{document}

\\begin{frame}
  \\titlepage
\\end{frame}

\\begin{frame}{Agenda}
  \\tableofcontents
\\end{frame}

\\section{Introduction \\& Objectives}

\\begin{frame}{Research Questions}
  \\begin{block}{Central Hypothesis}
    Integrating multi-omics priors improves out-of-distribution generalization across patient cohorts.
  \\end{block}
  \\vspace{0.5em}
  \\begin{itemize}
    \\item \\textbf{Aim 1}: Formulate a tractable variational objective.
    \\item \\textbf{Aim 2}: Validate on longitudinal clinical datasets.
  \\end{itemize}
\\end{frame}

\\section{Methodology}

\\begin{frame}{Two-Column Model Overview}
  \\begin{columns}[T]
    \\begin{column}{0.48\\textwidth}
      \\textbf{Theoretical Formulation}
      \\begin{equation}
        p(z \\mid x) \\approx q_\\phi(z \\mid x)
      \\end{equation}
      \\begin{itemize}
        \\item Prior regularization via KL divergence.
        \\item Exact gradient propagation.
      \\end{itemize}
    \\end{column}
    \\begin{column}{0.48\\textwidth}
      \\textbf{Validation Protocol}
      \\begin{itemize}
        \\item 5-fold stratified cross-validation.
        \\item External holdout cohort ($N = 320$).
        \\item Bootstrap 95\\% confidence intervals.
      \\end{itemize}
    \\end{column}
  \\end{columns}
\\end{frame}

\\section{Conclusion}

\\begin{frame}{Summary \\& Acknowledgments}
  \\begin{alertblock}{Main Contribution}
    Open-source software and reproducible benchmarks published under Apache-2.0.
  \\end{alertblock}
  \\vspace{0.6em}
  Thank you for your attention. Questions?
\\end{frame}

\\end{document}
`,
  },
  {
    id: "beamer-lightning",
    title: "Conference Lightning Talk Beamer (.tex)",
    category: "beamer",
    description:
      "5-minute high-contrast Boadilla Beamer deck focused on key equation, benchmark table, and takeaways.",
    suggestedFilename: "beamer_lightning.tex",
    content: `% 5-Minute Conference Lightning Talk Beamer Template
\\documentclass[aspectratio=169,14pt]{beamer}

\\usetheme{Boadilla}
\\usecolortheme{beaver}
\\setbeamertemplate{navigation symbols}{}

\\usepackage{amsmath,booktabs}

\\title{Fast \\& Reproducible Pipelines in 5 Minutes}
\\author{Speaker Name}
\\institute{Symposium 2026}
\\date{\\today}

\\begin{document}

\\begin{frame}
  \\titlepage
\\end{frame}

\\begin{frame}{1. The Bottleneck}
  \\centering
  \\Large
  Why do 60\\% of published notebooks fail to reproduce?
  \\vspace{1em}
  \\normalsize
  \\begin{itemize}
    \\item Implicit global environments and unpinned dependencies.
    \\item Manual copy-paste between analysis and manuscript.
  \\end{itemize}
\\end{frame}

\\begin{frame}{2. Core Insight}
  \\[
    \\text{Reproducibility} = \\text{Pinned Environment} + \\text{Automated Build}
  \\]
  \\begin{table}
    \\centering
    \\begin{tabular}{lc}
      \\toprule
      Workflow & Setup Time \\\\
      \\midrule
      Manual & 45 min \\\\
      Automated & \\textbf{90 sec} \\\\
      \\bottomrule
    \\end{tabular}
  \\end{table}
\\end{frame}

\\begin{frame}{3. Try It Today}
  \\centering
  \\Large
  Scan or visit the repository to reproduce all figures in one command.
\\end{frame}

\\end{document}
`,
  },
  {
    id: "marp-markdown",
    title: "Marp Open-Source Markdown Deck (.md)",
    category: "markdown",
    description:
      "Standard Marp-compatible Markdown slides with YAML header, pagination, KaTeX math, and code blocks.",
    suggestedFilename: "marp_slides.md",
    content: `---
marp: true
theme: default
paginate: true
math: katex
header: "Scientific Research Deck"
footer: "Author Name · 2026"
---

# Quantitative Research Presentation
## Open-Source Marp Markdown Deck

**Author Name**
Department of Scientific Computing

---

## 1. Motivation & Context

- Open-source Markdown slides version cleanly in **Git**.
- Supports inline and display math:

$$E = mc^2 \\quad \\text{and} \\quad \\hat{\\beta} = (X^\\top X)^{-1} X^\\top y$$

- Exportable to HTML, PDF, and PPTX via Marp CLI or Imladris.

---

## 2. Reproducible Code Snippet

\`\`\`python
import math

def shannon_entropy(probs: list[float]) -> float:
    return -sum(p * math.log2(p) for p in probs if p > 0)

print(f"Entropy: {shannon_entropy([0.5, 0.25, 0.25]):.3f} bits")
\`\`\`

---

## 3. Summary Table

| Metric | Baseline | Proposed |
| :--- | :---: | :---: |
| Precision | 0.84 | **0.92** |
| Recall | 0.81 | **0.90** |
| Latency (ms) | 42.0 | **11.5** |

---

## Thank You

Questions & Discussion
`,
  },
  {
    id: "revealjs-qmd",
    title: "Interactive Conference Deck (RevealJS .qmd)",
    category: "quarto",
    description:
      "HTML5 presentation rendered with KaTeX math, R plots, and slide navigation.",
    suggestedFilename: "presentation.qmd",
    content: `---
title: "Genomic and Biostatistical Investigation"
subtitle: "Reproducible Workflow via Imladris and Arekyer"
author: "Researcher Name"
format:
  revealjs:
    theme: dark
    transition: slide
    slide-number: true
    chalkboard: false
    embed-resources: true
    html-math-method: katex
---

## 1. Experimental Hypothesis and Stoichiometry

Scientific reaction modeling with natural chemical syntax:

$$\\ce{E + S <=>[$k_1$][$k_{-1}$] ES ->[$k_{\\text{cat}}$] E + P}$$

- Substrate concentration dynamics
- Enzyme saturation threshold
- Michaelis-Menten kinetic verification

---

## 2. Upstream Galaxy Provenance (Arekyer)

\`\`\`{r}
#| echo: true
#| fig-cap: "Differential Gene Expression Volcano Plot"
library(ggplot2)
df <- data.frame(
  log2FC = rnorm(100, mean = 0, sd = 1.5),
  padj = runif(100, min = 0.0001, max = 0.05)
)
ggplot(df, aes(x = log2FC, y = -log10(padj))) +
  geom_point(color = "#3584e4", alpha = 0.8) +
  theme_minimal() +
  labs(title = "RNA-Seq Expression Delta", x = "log2 Fold Change", y = "-log10 Adjusted P-Value")
\`\`\`

---

## 3. Conclusions and Perspectives

1. High statistical power achieved across primary cohorts.
2. Verified cryptographic GxP SHA-256 provenance manifest generated.
3. Live interactive deck export completed via Imladris.
`,
  },
  {
    id: "quarto-beamer",
    title: "Academic Conference Slides (Quarto Beamer .qmd)",
    category: "quarto",
    description:
      "Quarto-to-Beamer 16:9 PDF deck with executable Python/R chunks and professional math fonts.",
    suggestedFilename: "slides.qmd",
    content: `---
title: "Title of Scientific Presentation"
subtitle: "Conference Proceedings and Statistical Evaluation"
author: "Author Name"
institute: "Department of Computational Biology"
date: "\\\\today"
format:
  beamer:
    aspectratio: 169
    theme: Madrid
    colortheme: whale
    fonttheme: professionalfonts
---

## Introduction and Study Rationale

- Study Cohort: $N = 450$ randomized subjects.
- Primary Endpoint: Progression-Free Survival (PFS) hazard ratio $< 0.70$.
- Regulatory Standard: ICH E9 Statistical Principles for Clinical Trials.

## Statistical Methodology

$$\\log\\left(\\frac{p}{1 - p}\\right) = \\beta_0 + \\beta_1 X_{\\text{treatment}} + \\gamma Z_{\\text{covariates}}$$

\`\`\`{python}
#| echo: true
import numpy as np
hazard_ratios = np.array([0.62, 0.58, 0.71, 0.65])
print(f"Mean Hazard Ratio: {hazard_ratios.mean():.2f}")
\`\`\`

## Summary of Findings

- Statistically significant survival benefit observed ($p < 0.001$).
- Full dataset reproducible via isolated lockfile environment.
`,
  },
  {
    id: "slidev-ts",
    title: "Slidev / Data-Driven Metrics Deck (.ts)",
    category: "typescript",
    description:
      "TypeScript presentation script generating Slidev-compatible Markdown slides from typed benchmark data.",
    suggestedFilename: "slidev_deck.ts",
    content: `// Open-source Slidev-compatible Data-Driven Presentation Builder (TypeScript)
export interface ExperimentMetric {
  model: string;
  accuracy: number;
  f1Score: number;
  latencyMs: number;
}

const benchmarkResults: ExperimentMetric[] = [
  { model: "Logistic Regression", accuracy: 84.2, f1Score: 0.83, latencyMs: 1.2 },
  { model: "Random Forest", accuracy: 89.7, f1Score: 0.89, latencyMs: 8.4 },
  { model: "Proposed Transformer", accuracy: 94.5, f1Score: 0.94, latencyMs: 12.1 },
];

function formatMarkdownTable(rows: ExperimentMetric[]): string {
  const header = "| Model | Accuracy (%) | F1 | Latency (ms) |\\n| :--- | :---: | :---: | :---: |";
  const body = rows
    .map((r) => \`| \${r.model} | \${r.accuracy.toFixed(1)} | \${r.f1Score.toFixed(2)} | \${r.latencyMs.toFixed(1)} |\`)
    .join("\\n");
  return \`\${header}\\n\${body}\`;
}

const slidevMarkdown = \`---
theme: default
title: Data-Driven Benchmark Deck
---

# Experimental Results Overview
Generated programmatically from TypeScript benchmark records.

---

# Model Comparison

\${formatMarkdownTable(benchmarkResults)}

---

# Conclusion

- Best accuracy: **\${benchmarkResults[benchmarkResults.length - 1]!.model}** (\${benchmarkResults[benchmarkResults.length - 1]!.accuracy}%)
\`;

console.log(slidevMarkdown);
`,
  },
  {
    id: "typst-poster",
    title: "Symposium Conference Poster (Typst .qmd)",
    category: "typst",
    description:
      "3-column A0 academic conference poster layout with volcano plots, wet-lab methods, and references.",
    suggestedFilename: "poster.qmd",
    content: `---
title: "Multi-Omics Profiling of Cellular Signatures"
author: "Author One, Author Two, and Principal Investigator"
institute: "Institute for Advanced Bioinformatics"
format:
  typst:
    papersize: a0
    margin: 2cm
---

\`\`\`{=typst}
#set columns(3, gutter: 1.5em)
\`\`\`

# 1. Abstract

This 3-column symposium poster demonstrates Imladris multi-format publishing. Scientific documents compile to high-resolution print PDF with Typst, R/Python graphics, and KaTeX.

# 2. Wet-Lab & Data Pipeline

1. **Cell Culture & Perturbation**: Targeted gene knockdown assays ($n = 6$ biological replicates).
2. **Sequencing & Galaxy API**: Processed via Galaxy Cloud REST workflows using Arekyer.
3. **Reproducibility**: Environment locked via \`micromamba\` and \`renv\`.

# 3. Differential Expression (Volcano Plot)

\`\`\`{r}
#| echo: false
#| fig-width: 7
#| fig-height: 5
set.seed(42)
n_genes <- 400
df <- data.frame(
  log2FC = rnorm(n_genes, 0, 1.5),
  negLog10P = rexp(n_genes, rate = 0.6)
)
df$sig <- abs(df$log2FC) > 1.5 & df$negLog10P > 1.3
plot(
  df$log2FC, df$negLog10P,
  col = ifelse(df$sig, "#c01c28", "#77767b"),
  pch = 19, cex = 0.8,
  xlab = "log2 Fold Change",
  ylab = "-log10(p-value)",
  main = "Volcano Plot: Knockdown vs Control"
)
abline(h = 1.3, lty = 2, col = "#1c71d8")
abline(v = c(-1.5, 1.5), lty = 2, col = "#1c71d8")
\`\`\`

# 4. References & Acknowledgements

- Funded by European Research Council (ERC) grant.
- Authored with Imladris Scientific Notebook Studio.
`,
  },
];

export function escapeLatexText(text: string): string {
  return text
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}");
}

export function generateLatexDocument(
  templateId: string,
  citationStyleId: string,
  title: string,
  author: string,
  bibBasename = "references"
): string {
  const tpl =
    PUBLISHER_TEMPLATES.find((t) => t.id === templateId) ?? PUBLISHER_TEMPLATES[0]!;
  const citeStyle =
    CITATION_STYLES.find((c) => c.id === citationStyleId) ??
    CITATION_STYLES.find((c) => c.id === tpl.defaultCitationId) ??
    CITATION_STYLES[0]!;

  const safeTitle = escapeLatexText(
    title.trim() || "Untitled Scientific Manuscript"
  );
  const safeAuthor = escapeLatexText(author.trim() || "Researcher Name");
  let safeBib = bibBasename.trim();
  if (safeBib.endsWith(".bib")) {
    safeBib = safeBib.slice(0, -4).trim();
  }
  if (!safeBib) safeBib = "references";

  const docClassLine = tpl.classOptions
    ? `\\documentclass[${tpl.classOptions}]{${tpl.documentClass}}`
    : `\\documentclass{${tpl.documentClass}}`;

  const classLoadsNatbib =
    tpl.documentClass === "acmart" ||
    tpl.documentClass === "revtex4-2" ||
    tpl.documentClass === "elsarticle";

  let citePreamble = citeStyle.preambleTex.replaceAll("%BIB%", safeBib);
  let bibBlock = citeStyle.bibliographyTex.replaceAll("%BIB%", safeBib);
  let citeCmd = citeStyle.citeCommand;

  if (classLoadsNatbib) {
    if (citeStyle.usesBiblatex) {
      citePreamble = `% Author-year citation support provided by document class (${tpl.documentClass} natbib)`;
      bibBlock = `\\bibliographystyle{apalike}\n\\bibliography{${safeBib}}`;
      citeCmd = "\\citep{example2026}";
    } else if (citePreamble.includes("natbib")) {
      citePreamble = `% Citation support provided by document class (${tpl.documentClass})`;
    }
  }

  const front = tpl.frontmatterMacro
    .replaceAll("%TITLE%", safeTitle)
    .replaceAll("%AUTHOR%", safeAuthor);
  const body = tpl.bodySections.replaceAll("%CITE%", citeCmd);

  const lines: string[] = [
    `%% Template: ${tpl.name} (${tpl.publisher})`,
    `%% Citation Style: ${citeStyle.name}`,
    docClassLine,
    "",
  ];
  if (citePreamble) lines.push(citePreamble);
  lines.push(tpl.extraPackages, "", "\\begin{document}", "", front, "", body, "", bibBlock, "", "\\end{document}", "");
  return lines.join("\n");
}

export interface RprojOptions {
  restoreWorkspace?: "Default" | "Yes" | "No";
  saveWorkspace?: "Default" | "Yes" | "No";
  alwaysSaveHistory?: "Default" | "Yes" | "No";
  enableCodeIndexing?: boolean;
  useSpacesForTab?: boolean;
  numSpacesForTab?: number;
  encoding?: string;
  autoAppendNewline?: boolean;
  stripTrailingWhitespace?: boolean;
  lineEndingConversion?: "Posix" | "Windows" | "Default";
}

export function generateRprojContent(opts: RprojOptions = {}): string {
  const restore = opts.restoreWorkspace ?? "No";
  const save = opts.saveWorkspace ?? "No";
  const history = opts.alwaysSaveHistory ?? "Default";
  const indexing = opts.enableCodeIndexing ?? true;
  const useSpaces = opts.useSpacesForTab ?? true;
  const numSpaces = opts.numSpacesForTab ?? 2;
  const encoding = opts.encoding ?? "UTF-8";
  const appendNl = opts.autoAppendNewline ?? true;
  const stripWs = opts.stripTrailingWhitespace ?? true;
  const lineEnd = opts.lineEndingConversion ?? "Posix";

  return [
    "Version: 1.0",
    "",
    `RestoreWorkspace: ${restore}`,
    `SaveWorkspace: ${save}`,
    `AlwaysSaveHistory: ${history}`,
    "",
    `EnableCodeIndexing: ${indexing ? "Yes" : "No"}`,
    `UseSpacesForTab: ${useSpaces ? "Yes" : "No"}`,
    `NumSpacesForTab: ${numSpaces}`,
    `Encoding: ${encoding}`,
    "",
    "RnwWeave: knitr",
    "LaTeX: pdfLaTeX",
    "",
    `AutoAppendNewline: ${appendNl ? "Yes" : "No"}`,
    `StripTrailingWhitespace: ${stripWs ? "Yes" : "No"}`,
    `LineEndingConversion: ${lineEnd}`,
    "",
  ].join("\n");
}
