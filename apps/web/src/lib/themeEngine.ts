// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import {
  GNOME_ACCENT_COLORS,
  THEME_PALETTES,
  type ThemePalette,
} from "@imladris/shared";

export interface AppearancePrefs {
  paletteId: string;
  accentColor: string;
  eyeFriendlySepia: boolean;
  editorFontSize: number;
  phiLock: boolean;
}

const PREFS_STORAGE_KEY = "imladris_web_appearance_prefs_v1";

export const DEFAULT_APPEARANCE_PREFS: AppearancePrefs = {
  paletteId: "adwaita",
  accentColor: "blue",
  eyeFriendlySepia: false,
  editorFontSize: 13.5,
  phiLock: false,
};

export function loadAppearancePrefs(): AppearancePrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APPEARANCE_PREFS };
    const parsed = JSON.parse(raw) as Partial<AppearancePrefs>;
    return {
      paletteId: typeof parsed.paletteId === "string" ? parsed.paletteId : DEFAULT_APPEARANCE_PREFS.paletteId,
      accentColor: typeof parsed.accentColor === "string" ? parsed.accentColor : DEFAULT_APPEARANCE_PREFS.accentColor,
      eyeFriendlySepia: Boolean(parsed.eyeFriendlySepia),
      editorFontSize:
        typeof parsed.editorFontSize === "number" && parsed.editorFontSize >= 10 && parsed.editorFontSize <= 24
          ? parsed.editorFontSize
          : DEFAULT_APPEARANCE_PREFS.editorFontSize,
      phiLock: Boolean(parsed.phiLock),
    };
  } catch {
    return { ...DEFAULT_APPEARANCE_PREFS };
  }
}

export function saveAppearancePrefs(prefs: AppearancePrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return `rgba(128, 128, 128, ${alpha})`;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function findPaletteById(paletteId: string): ThemePalette | undefined {
  return THEME_PALETTES.find((p) => p.id === paletteId);
}

export function applyAppearanceToDom(
  prefs: AppearancePrefs,
  fallbackTheme: "light" | "dark"
): "light" | "dark" {
  if (typeof document === "undefined") return fallbackTheme;
  const root = document.documentElement;
  const pal = findPaletteById(prefs.paletteId);
  const effectiveTheme: "light" | "dark" =
    pal && pal.id !== "adwaita" ? (pal.isDark ? "dark" : "light") : fallbackTheme;

  root.setAttribute("data-theme", effectiveTheme);
  root.setAttribute("data-sepia", prefs.eyeFriendlySepia ? "true" : "false");
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute("content", effectiveTheme);

  root.style.setProperty("--editor-font-size", `${prefs.editorFontSize}px`);

  // Apply palette surface variables (or clear for default Adwaita light/dark CSS cascade)
  if (pal && pal.id !== "adwaita") {
    root.style.setProperty("--bg-window", pal.windowBg);
    root.style.setProperty("--bg-header", pal.headerBg);
    root.style.setProperty("--bg-surface", pal.viewBg);
    root.style.setProperty("--bg-sidebar", pal.cardBg);
    root.style.setProperty("--fg-primary", pal.windowFg);
    root.style.setProperty("--fg-muted", hexToRgba(pal.windowFg, 0.68));
    root.style.setProperty("--border-subtle", hexToRgba(pal.windowFg, 0.16));
    root.style.setProperty("--bg-hover", hexToRgba(pal.windowFg, 0.08));
    root.style.setProperty("--resize-handle", hexToRgba(pal.windowFg, 0.15));
  } else {
    root.style.removeProperty("--bg-window");
    root.style.removeProperty("--bg-header");
    root.style.removeProperty("--bg-surface");
    root.style.removeProperty("--bg-sidebar");
    root.style.removeProperty("--fg-primary");
    root.style.removeProperty("--fg-muted");
    root.style.removeProperty("--border-subtle");
    root.style.removeProperty("--bg-hover");
    root.style.removeProperty("--resize-handle");
  }

  // Apply GNOME Accent Color
  const accentEntry = GNOME_ACCENT_COLORS.find((a) => a.id === prefs.accentColor);
  if (accentEntry) {
    root.style.setProperty("--accent", accentEntry.hex);
    root.style.setProperty("--accent-fg", "#ffffff");
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-fg");
  }

  return effectiveTheme;
}
