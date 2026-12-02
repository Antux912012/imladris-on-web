// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

export interface MathChemConversion {
  input: string;
  mode: "math" | "chemistry";
  latex: string;
  mhchem?: string;
  displayLatex: string;
  inlineLatex: string;
}

export interface MathChemPreset {
  id: string;
  title: string;
  category: "Math" | "Chemistry";
  naturalInput: string;
  mode: "math" | "chemistry";
  description: string;
}

export const MATH_CHEM_PRESETS: readonly MathChemPreset[] = [
  // Mathematics Presets (matching native MathChemEngine.vala)
  {
    id: "quadratic",
    title: "Quadratic Formula",
    category: "Math",
    naturalInput: "x = (-b +- sqrt(b^2 - 4*a*c)) / (2*a)",
    mode: "math",
    description: "Roots of a second-degree polynomial equation",
  },
  {
    id: "gaussian",
    title: "Gaussian Normal Distribution",
    category: "Math",
    naturalInput:
      "f(x) = (1 / (sigma * sqrt(2*pi))) * exp(-((x - mu)^2) / (2*sigma^2))",
    mode: "math",
    description: "Probability density function of the normal distribution",
  },
  {
    id: "gaussian-integral",
    title: "Definite Gaussian Integral",
    category: "Math",
    naturalInput: "int(0, inf) e^(-x^2) dx = sqrt(pi) / 2",
    mode: "math",
    description: "Improper integral of the Gaussian function",
  },
  {
    id: "sample-sd",
    title: "Sample Standard Deviation",
    category: "Math",
    naturalInput: "s = sqrt((1 / (n - 1)) * sum(i=1, n) (x_i - bar(x))^2)",
    mode: "math",
    description: "Unbiased estimator of population variance root",
  },
  {
    id: "bayes",
    title: "Bayes' Theorem",
    category: "Math",
    naturalInput: "P(A|B) = (P(B|A) * P(A)) / P(B)",
    mode: "math",
    description: "Conditional probability inversion formula",
  },
  {
    id: "shannon-entropy",
    title: "Shannon Entropy",
    category: "Math",
    naturalInput: "H(X) = -sum(i=1, n) P(x_i) * log_2(P(x_i))",
    mode: "math",
    description: "Information content measure in bits",
  },
  {
    id: "rotation-matrix",
    title: "Linear Transformation Matrix",
    category: "Math",
    naturalInput:
      "A = matrix([cos(theta), -sin(theta)], [sin(theta), cos(theta)])",
    mode: "math",
    description: "Two-dimensional rotation matrix in Euclidean space",
  },
  {
    id: "wave-pde",
    title: "Partial Differential Wave Equation",
    category: "Math",
    naturalInput: "partial^2 u / partial t^2 = c^2 * nabla^2 u",
    mode: "math",
    description: "Second-order linear wave propagation PDE",
  },
  // Chemistry & Biochemistry Presets
  {
    id: "photosynthesis",
    title: "Photosynthesis Reaction",
    category: "Chemistry",
    naturalInput:
      "6CO2(g) + 6H2O(l) ->[h*nu][chlorophyll] C6H12O6(aq) + 6O2(g)",
    mode: "chemistry",
    description: "Light-driven synthesis of glucose from carbon dioxide and water",
  },
  {
    id: "haber-bosch",
    title: "Haber-Bosch Ammonia Synthesis",
    category: "Chemistry",
    naturalInput: "N2(g) + 3H2(g) <=>[Fe catalyst][450 C, 200 atm] 2NH3(g)",
    mode: "chemistry",
    description: "Reversible catalytic nitrogen fixation equilibrium",
  },
  {
    id: "acetic-acid",
    title: "Acetic Acid Dissociation",
    category: "Chemistry",
    naturalInput: "CH3COOH(aq) + H2O(l) <=> CH3COO^-(aq) + H3O^+(aq)",
    mode: "chemistry",
    description: "Weak acid proton transfer equilibrium in aqueous solution",
  },
  {
    id: "agcl-precip",
    title: "Silver Chloride Precipitation",
    category: "Chemistry",
    naturalInput: "Ag^+(aq) + Cl^-(aq) -> AgCl(v)",
    mode: "chemistry",
    description: "Ionic precipitation forming insoluble solid",
  },
  {
    id: "carbonate-buffer",
    title: "Carbonate Buffering System",
    category: "Chemistry",
    naturalInput: "CO2(g) + H2O(l) <=> H2CO3(aq) <=> HCO3^-(aq) + H^+(aq)",
    mode: "chemistry",
    description: "Blood plasma and ocean bicarbonate buffer equilibrium",
  },
  {
    id: "permanganate-redox",
    title: "Redox Permanganate Titration",
    category: "Chemistry",
    naturalInput:
      "MnO4^-(aq) + 5Fe^2+(aq) + 8H^+(aq) -> Mn^2+(aq) + 5Fe^3+(aq) + 4H2O(l)",
    mode: "chemistry",
    description: "Half-cell balanced oxidation-reduction reaction in acidic medium",
  },
  {
    id: "water-autoion",
    title: "Water Autoionization",
    category: "Chemistry",
    naturalInput: "2H2O(l) <=> H3O^+(aq) + OH^-(aq)",
    mode: "chemistry",
    description: "Self-ionization equilibrium of water",
  },
  {
    id: "aerobic-respiration",
    title: "Cellular Aerobic Respiration",
    category: "Chemistry",
    naturalInput: "C6H12O6(s) + 6O2(g) ->[enzymes] 6CO2(g) + 6H2O(l) + ATP",
    mode: "chemistry",
    description: "Metabolic oxidation of glucose releasing chemical energy",
  },
];

function findMatchingDelimiter(
  s: string,
  openPos: number,
  openCh: string,
  closeCh: string
): number {
  let depth = 0;
  for (let i = openPos; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingDelimiterBackward(
  s: string,
  closePos: number,
  openCh: string,
  closeCh: string
): number {
  let depth = 0;
  for (let i = closePos; i >= 0; i--) {
    const ch = s[i]!;
    if (ch === closeCh) depth++;
    else if (ch === openCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findTopLevelComma(inner: string): number {
  let depthP = 0;
  let depthB = 0;
  let depthC = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (ch === "(") depthP++;
    else if (ch === ")") depthP--;
    else if (ch === "[") depthB++;
    else if (ch === "]") depthB--;
    else if (ch === "{") depthC++;
    else if (ch === "}") depthC--;
    else if (ch === "," && depthP === 0 && depthB === 0 && depthC === 0) {
      return i;
    }
  }
  return -1;
}

function isAlnum(ch: string | undefined): boolean {
  if (!ch) return false;
  return /^[A-Za-z0-9]$/.test(ch);
}

function expandMatrices(input: string): string {
  let s = input;
  let idx = s.indexOf("matrix(");
  while (idx >= 0) {
    const openP = idx + 6;
    const closeP = findMatchingDelimiter(s, openP, "(", ")");
    if (closeP < 0) break;

    const inner = s.slice(openP + 1, closeP).trim();
    const rows: string[] = [];

    if (inner.includes("[")) {
      let pos = 0;
      while (pos < inner.length) {
        const bStart = inner.indexOf("[", pos);
        if (bStart < 0) break;
        const bEnd = findMatchingDelimiter(inner, bStart, "[", "]");
        if (bEnd < 0) break;
        const rowContent = inner.slice(bStart + 1, bEnd);
        const cells = rowContent
          .split(",")
          .map((c) => naturalMathToLatex(c.trim()).latex);
        rows.push(cells.join(" & "));
        pos = bEnd + 1;
      }
    } else {
      for (const r of inner.split(";")) {
        const cells = r
          .split(",")
          .map((c) => naturalMathToLatex(c.trim()).latex);
        rows.push(cells.join(" & "));
      }
    }

    const matrixLatex = `\\begin{pmatrix} ${rows.join(" \\\\ ")} \\end{pmatrix}`;
    s = s.slice(0, idx) + matrixLatex + s.slice(closeP + 1);
    idx = s.indexOf("matrix(");
  }
  return s;
}

function expandTwoArgFunc(
  input: string,
  funcName: string,
  prefix: string,
  mid: string,
  suffix: string
): string {
  let s = input;
  const token = `${funcName}(`;
  let searchFrom = 0;
  while (searchFrom < s.length) {
    const idx = s.indexOf(token, searchFrom);
    if (idx < 0) break;
    if (idx > 0 && (s[idx - 1] === "\\" || isAlnum(s[idx - 1]))) {
      searchFrom = idx + token.length;
      continue;
    }
    const openP = idx + funcName.length;
    const closeP = findMatchingDelimiter(s, openP, "(", ")");
    if (closeP < 0) break;

    const inner = s.slice(openP + 1, closeP);
    const commaIdx = findTopLevelComma(inner);
    if (commaIdx >= 0) {
      const arg1 = naturalMathToLatex(inner.slice(0, commaIdx).trim()).latex;
      const arg2 = naturalMathToLatex(inner.slice(commaIdx + 1).trim()).latex;
      const replacement = `${prefix}${arg1}${mid}${arg2}${suffix}`;
      s = s.slice(0, idx) + replacement + s.slice(closeP + 1);
      searchFrom = idx + replacement.length;
    } else {
      searchFrom = closeP + 1;
    }
  }
  return s;
}

function expandOneArgFunc(
  input: string,
  funcName: string,
  prefix: string,
  suffix: string
): string {
  let s = input;
  const token = `${funcName}(`;
  let searchFrom = 0;
  while (searchFrom < s.length) {
    const idx = s.indexOf(token, searchFrom);
    if (idx < 0) break;
    if (idx > 0 && (s[idx - 1] === "\\" || isAlnum(s[idx - 1]))) {
      searchFrom = idx + token.length;
      continue;
    }
    const openP = idx + funcName.length;
    const closeP = findMatchingDelimiter(s, openP, "(", ")");
    if (closeP < 0) break;

    const inner = naturalMathToLatex(s.slice(openP + 1, closeP).trim()).latex;
    const replacement = `${prefix}${inner}${suffix}`;
    s = s.slice(0, idx) + replacement + s.slice(closeP + 1);
    searchFrom = idx + replacement.length;
  }
  return s;
}

function convertScriptGroups(input: string, op: "^" | "_"): string {
  let s = input;
  const pat = `${op}(`;
  let idx = s.indexOf(pat);
  while (idx >= 0) {
    const openP = idx + 1;
    const closeP = findMatchingDelimiter(s, openP, "(", ")");
    if (closeP < 0) break;
    const inner = naturalMathToLatex(s.slice(openP + 1, closeP)).latex;
    s = `${s.slice(0, idx)}${op}{${inner}}${s.slice(closeP + 1)}`;
    idx = s.indexOf(pat);
  }
  return s;
}

function convertNaturalFractions(input: string): string {
  let s = input;
  let searchPos = 0;

  while (searchPos < s.length) {
    const slash = s.indexOf("/", searchPos);
    if (slash <= 0 || slash >= s.length - 1) break;

    let leftEnd = slash - 1;
    while (leftEnd >= 0 && s[leftEnd] === " ") leftEnd--;
    if (leftEnd < 0) {
      searchPos = slash + 1;
      continue;
    }

    let leftStart = leftEnd;
    let numStr = "";
    if (s[leftEnd] === ")") {
      leftStart = findMatchingDelimiterBackward(s, leftEnd, "(", ")");
      if (leftStart < 0) {
        searchPos = slash + 1;
        continue;
      }
      let fnStart = leftStart;
      while (fnStart > 0 && (isAlnum(s[fnStart - 1]) || s[fnStart - 1] === "\\")) {
        fnStart--;
      }
      if (fnStart < leftStart) {
        leftStart = fnStart;
        numStr = s.slice(leftStart, leftEnd + 1);
      } else {
        numStr = s.slice(leftStart + 1, leftEnd);
      }
    } else if (s[leftEnd] === "}") {
      leftStart = findMatchingDelimiterBackward(s, leftEnd, "{", "}");
      if (leftStart < 0) {
        searchPos = slash + 1;
        continue;
      }
      while (
        leftStart > 0 &&
        (isAlnum(s[leftStart - 1]) ||
          s[leftStart - 1] === "\\" ||
          s[leftStart - 1] === "^" ||
          s[leftStart - 1] === "_")
      ) {
        leftStart--;
      }
      numStr = s.slice(leftStart, leftEnd + 1);
    } else {
      while (
        leftStart > 0 &&
        (isAlnum(s[leftStart - 1]) ||
          s[leftStart - 1] === "_" ||
          s[leftStart - 1] === "^" ||
          s[leftStart - 1] === "\\" ||
          s[leftStart - 1] === ".")
      ) {
        leftStart--;
      }
      numStr = s.slice(leftStart, leftEnd + 1);
    }

    if (!numStr.trim()) {
      searchPos = slash + 1;
      continue;
    }

    let rightStart = slash + 1;
    while (rightStart < s.length && s[rightStart] === " ") rightStart++;
    if (rightStart >= s.length) break;

    let rightEnd = rightStart;
    let denStr = "";
    if (s[rightStart] === "(") {
      rightEnd = findMatchingDelimiter(s, rightStart, "(", ")");
      if (rightEnd < 0) {
        searchPos = slash + 1;
        continue;
      }
      denStr = s.slice(rightStart + 1, rightEnd);
    } else {
      while (
        rightEnd < s.length &&
        (isAlnum(s[rightEnd]) ||
          s[rightEnd] === "_" ||
          s[rightEnd] === "^" ||
          s[rightEnd] === "\\" ||
          s[rightEnd] === "." ||
          s[rightEnd] === "{" ||
          s[rightEnd] === "}" ||
          s[rightEnd] === "(")
      ) {
        if (s[rightEnd] === "(") {
          const subClose = findMatchingDelimiter(s, rightEnd, "(", ")");
          if (subClose > rightEnd) {
            rightEnd = subClose + 1;
            break;
          }
        }
        rightEnd++;
      }
      rightEnd--;
      denStr = s.slice(rightStart, rightEnd + 1);
    }

    if (!denStr.trim()) {
      searchPos = slash + 1;
      continue;
    }

    const cleanNum = naturalMathToLatex(numStr.trim()).latex;
    const cleanDen = naturalMathToLatex(denStr.trim()).latex;
    const frac = `\\frac{${cleanNum}}{${cleanDen}}`;
    s = s.slice(0, leftStart) + frac + s.slice(rightEnd + 1);
    searchPos = leftStart + frac.length;
  }

  return s;
}

const MATH_TOKEN_MAP: Record<string, string> = {
  infinity: "\\infty",
  inf: "\\infty",
  alpha: "\\alpha",
  beta: "\\beta",
  gamma: "\\gamma",
  delta: "\\delta",
  epsilon: "\\epsilon",
  varepsilon: "\\varepsilon",
  zeta: "\\zeta",
  eta: "\\eta",
  theta: "\\theta",
  iota: "\\iota",
  kappa: "\\kappa",
  lambda: "\\lambda",
  mu: "\\mu",
  nu: "\\nu",
  xi: "\\xi",
  pi: "\\pi",
  rho: "\\rho",
  sigma: "\\sigma",
  tau: "\\tau",
  upsilon: "\\upsilon",
  phi: "\\phi",
  varphi: "\\varphi",
  chi: "\\chi",
  psi: "\\psi",
  omega: "\\omega",
  Gamma: "\\Gamma",
  Delta: "\\Delta",
  Theta: "\\Theta",
  Lambda: "\\Lambda",
  Xi: "\\Xi",
  Pi: "\\Pi",
  Sigma: "\\Sigma",
  Phi: "\\Phi",
  Psi: "\\Psi",
  Omega: "\\Omega",
  nabla: "\\nabla",
  partial: "\\partial",
  forall: "\\forall",
  exists: "\\exists",
  notin: "\\notin",
  subset: "\\subset",
  subseteq: "\\subseteq",
  union: "\\cup",
  intersect: "\\cap",
  approx: "\\approx",
  propto: "\\propto",
  times: "\\times",
  cdot: "\\cdot",
  arcsin: "\\arcsin",
  arccos: "\\arccos",
  arctan: "\\arctan",
  sinh: "\\sinh",
  cosh: "\\cosh",
  tanh: "\\tanh",
  sin: "\\sin",
  cos: "\\cos",
  tan: "\\tan",
  log: "\\log",
  ln: "\\ln",
  exp: "\\exp",
  det: "\\det",
  min: "\\min",
  max: "\\max",
};

const MATH_TOKEN_RE = new RegExp(
  `(?<!\\\\)\\b(${Object.keys(MATH_TOKEN_MAP).join("|")})\\b`,
  "g"
);

function stripOuterDelimiters(input: string): string {
  let s = input.trim();
  if (s.startsWith("$$") && s.endsWith("$$") && s.length >= 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith("$") && s.endsWith("$") && s.length >= 2) {
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith("\\ce{") && s.endsWith("}") && s.length >= 5) {
    s = s.slice(4, -1).trim();
  }
  return s;
}

export function naturalMathToLatex(input: string): MathChemConversion {
  const raw = input.trim();
  let s = stripOuterDelimiters(raw);
  if (!s) {
    return {
      input: raw,
      mode: "math",
      latex: "",
      displayLatex: "",
      inlineLatex: "",
    };
  }

  s = expandMatrices(s);
  s = expandTwoArgFunc(s, "int", "\\int_{", "}^{", "}");
  s = expandTwoArgFunc(s, "integral", "\\int_{", "}^{", "}");
  s = expandTwoArgFunc(s, "sum", "\\sum_{", "}^{", "}");
  s = expandTwoArgFunc(s, "prod", "\\prod_{", "}^{", "}");
  s = expandTwoArgFunc(s, "frac", "\\frac{", "}{", "}");
  s = expandTwoArgFunc(s, "binom", "\\binom{", "}{", "}");
  s = expandTwoArgFunc(s, "root", "\\sqrt[", "]{", "}");

  s = expandOneArgFunc(s, "lim", "\\lim_{", "}");
  s = expandOneArgFunc(s, "sqrt", "\\sqrt{", "}");
  s = expandOneArgFunc(s, "cbrt", "\\sqrt[3]{", "}");
  s = expandOneArgFunc(s, "vec", "\\vec{", "}");
  s = expandOneArgFunc(s, "hat", "\\hat{", "}");
  s = expandOneArgFunc(s, "bar", "\\bar{", "}");
  s = expandOneArgFunc(s, "abs", "\\left|", "\\right|");
  s = expandOneArgFunc(s, "norm", "\\left\\|", "\\right\\|");

  s = s.replaceAll("partial^2 / partial", "\\frac{\\partial^2}{\\partial}");
  s = s.replace(
    /partial\^2\s*([a-zA-Z0-9_]+)\s*\/\s*partial\s*([a-zA-Z0-9_]+)\^2/g,
    "\\frac{\\partial^2 $1}{\\partial $2^2}"
  );
  s = s.replace(
    /partial\s*([a-zA-Z0-9_]*)\s*\/\s*partial\s*([a-zA-Z0-9_]+)/g,
    "\\frac{\\partial $1}{\\partial $2}"
  );
  s = s.replace(
    /\bd([a-zA-Z0-9_]*)\s*\/\s*d([a-zA-Z0-9_]+)\b/g,
    "\\frac{d$1}{d$2}"
  );

  s = convertNaturalFractions(s);
  s = convertScriptGroups(s, "^");
  s = convertScriptGroups(s, "_");

  s = s.replace(/\^([+-]?[a-zA-Z0-9]+)/g, "^{$1}");
  s = s.replace(/_([a-zA-Z0-9]+)/g, "_{$1}");

  s = s
    .replaceAll("<=>", "\\iff ")
    .replaceAll("<->", "\\leftrightarrow ")
    .replaceAll("=>", "\\implies ")
    .replaceAll("->", "\\to ")
    .replaceAll("<-", "\\leftarrow ")
    .replaceAll("+-", "\\pm ")
    .replaceAll("-+", "\\mp ")
    .replaceAll("!=", "\\neq ")
    .replaceAll("<=", "\\leq ")
    .replaceAll(">=", "\\geq ")
    .replaceAll("~=", "\\approx ")
    .replaceAll("==", "\\equiv ")
    .replaceAll("*", " \\cdot ");

  s = s.replace(MATH_TOKEN_RE, (m) => MATH_TOKEN_MAP[m] ?? m);
  s = s.replace(/ {2,}/g, " ").trim();

  return {
    input: raw,
    mode: "math",
    latex: s,
    displayLatex: `$$\n${s}\n$$`,
    inlineLatex: `$${s}$`,
  };
}

function formatArrowConditionLatex(cond: string): string {
  let c = cond.trim();
  if (c.startsWith("$") && c.endsWith("$") && c.length >= 2) {
    c = c.slice(1, -1).trim();
  } else {
    c = c.replaceAll("$", "");
  }
  if (c === "Delta" || c === "heat") return "\\Delta";
  if (c === "h*nu" || c === "h\\nu" || c === "light") return "h\\nu";
  if (c.includes("_") || c.includes("^") || c.includes("\\")) return c;
  return `\\text{${c}}`;
}

export function chemicalToLatex(input: string): MathChemConversion {
  const raw = input.trim();
  const s = stripOuterDelimiters(raw);
  if (!s) {
    return {
      input: raw,
      mode: "chemistry",
      latex: "",
      mhchem: "",
      displayLatex: "",
      inlineLatex: "",
    };
  }

  const mhchem = s
    .replaceAll("(v)", " v")
    .replaceAll("(down)", " v")
    .replaceAll("(^)", " ^")
    .replaceAll("(up)", " ^")
    .replaceAll("h*nu", "h\\nu");

  let out = "";
  let i = 0;
  const len = s.length;

  while (i < len) {
    const ch = s[i]!;
    if (ch === " " || ch === "\t") {
      out += " ";
      while (i < len && (s[i] === " " || s[i] === "\t")) i++;
      continue;
    }

    const rest = s.slice(i);
    if (
      rest.startsWith("<=>") ||
      rest.startsWith("<-->") ||
      rest.startsWith("<->") ||
      rest.startsWith("->") ||
      rest.startsWith("<-")
    ) {
      let arrowType = "->";
      if (rest.startsWith("<-->")) {
        arrowType = "<=>";
        i += 4;
      } else if (rest.startsWith("<=>")) {
        arrowType = "<=>";
        i += 3;
      } else if (rest.startsWith("<->")) {
        arrowType = "<->";
        i += 3;
      } else if (rest.startsWith("->")) {
        arrowType = "->";
        i += 2;
      } else {
        arrowType = "<-";
        i += 2;
      }

      let above = "";
      let below = "";
      if (i < len && s[i] === "[") {
        const close1 = findMatchingDelimiter(s, i, "[", "]");
        if (close1 > i) {
          above = formatArrowConditionLatex(s.slice(i + 1, close1));
          i = close1 + 1;
          if (i < len && s[i] === "[") {
            const close2 = findMatchingDelimiter(s, i, "[", "]");
            if (close2 > i) {
              below = formatArrowConditionLatex(s.slice(i + 1, close2));
              i = close2 + 1;
            }
          }
        }
      }

      if (arrowType === "<=>") {
        if (above && below) {
          out += `\\underset{${below}}{\\overset{${above}}{\\rightleftharpoons}}`;
        } else if (above) {
          out += `\\overset{${above}}{\\rightleftharpoons}`;
        } else {
          out += "\\rightleftharpoons";
        }
      } else if (arrowType === "<->") {
        out += "\\leftrightarrow";
      } else if (arrowType === "<-") {
        out += "\\leftarrow";
      } else {
        if (above && below) {
          out += `\\xrightarrow[${below}]{${above}}`;
        } else if (above) {
          out += `\\xrightarrow{${above}}`;
        } else {
          out += "\\rightarrow";
        }
      }
      continue;
    }

    if (ch === "(") {
      const closeP = findMatchingDelimiter(s, i, "(", ")");
      if (closeP > i) {
        const innerP = s.slice(i + 1, closeP).trim();
        if (innerP === "s" || innerP === "l" || innerP === "g" || innerP === "aq") {
          out += `_{\\text{(${innerP})}}`;
          i = closeP + 1;
          continue;
        }
        if (innerP === "v" || innerP === "down") {
          out += "\\downarrow";
          i = closeP + 1;
          continue;
        }
        if (innerP === "^" || innerP === "up") {
          out += "\\uparrow";
          i = closeP + 1;
          continue;
        }
      }
    }

    if (ch === "^") {
      i++;
      if (i < len && s[i] === "{") {
        const closeB = findMatchingDelimiter(s, i, "{", "}");
        if (closeB > i) {
          const charge = s.slice(i + 1, closeB);
          out += `^{${charge}}`;
          i = closeB + 1;
          continue;
        }
      }
      const cStart = i;
      while (i < len && /[0-9+-]/.test(s[i]!)) i++;
      const charge = s.slice(cStart, i);
      if (charge) out += `^{${charge}}`;
      continue;
    }

    if (ch === "*") {
      out += " \\cdot ";
      i++;
      continue;
    }

    if (/[A-Z]/.test(ch)) {
      const elStart = i;
      i++;
      while (i < len && /[a-z]/.test(s[i]!)) i++;
      const el = s.slice(elStart, i);
      out += `\\text{${el}}`;
      if (i < len && /[0-9]/.test(s[i]!)) {
        const dStart = i;
        while (i < len && /[0-9]/.test(s[i]!)) i++;
        out += `_{${s.slice(dStart, i)}}`;
      }
      continue;
    }

    if (ch === ")") {
      out += ")";
      i++;
      if (i < len && /[0-9]/.test(s[i]!)) {
        const dStart = i;
        while (i < len && /[0-9]/.test(s[i]!)) i++;
        out += `_{${s.slice(dStart, i)}}`;
      }
      continue;
    }

    out += ch;
    i++;
  }

  const latex = out.trim();
  return {
    input: raw,
    mode: "chemistry",
    latex,
    mhchem,
    displayLatex: `$$\\ce{${mhchem}}$$`,
    inlineLatex: `$${latex}$`,
  };
}
