// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderGit2, Globe, ShieldCheck, Users, TerminalSquare, FileCode2 } from "lucide-react";
import type { SsoProviderPublic, User } from "@imladris/shared";
import {
  api,
  getConfiguredServerUrl,
  setBrowserStandaloneMode,
  setConfiguredServerUrl,
} from "../lib/api";
import { githubStore } from "../lib/githubStore";

interface Props {
  onAuthenticated: (user: User) => void;
}

/**
 * Crisp pointer-reactive isometric schematic inspired by lucasmarkes/hairline.
 * Uses in-place SVG attribute updates, stops RAF when settled, and respects reduced motion.
 */
function HairlineStack() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const polyRefs = useRef<(SVGPolygonElement | null)[]>([]);
  const pinRefs = useRef<(SVGCircleElement | null)[]>([]);

  const layers = [
    { z: -36, stroke: "var(--border-strong)", accent: false },
    { z: -12, stroke: "var(--accent)", accent: false },
    { z: 12, stroke: "var(--frost-teal)", accent: false },
    { z: 36, stroke: "var(--accent)", accent: true },
  ];

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const w = 88;
    const h = 54;
    const proj = (x: number, y: number, z: number, rx: number, ry: number): [number, number] => [
      180 + (x - y) * 0.866 + rx * 10 * (z / 36),
      118 + (x + y) * (0.44 + ry * 0.06) - z * (1.1 + ry * 0.1),
    ];

    const render = (rx: number, ry: number) => {
      layers.forEach((layer, i) => {
        const s = layer.z * (1 + (Math.abs(rx) + Math.abs(ry)) * 0.1);
        const p0 = proj(-w, -h, s, rx, ry);
        const p1 = proj(w, -h, s, rx, ry);
        const p2 = proj(w, h, s, rx, ry);
        const p3 = proj(-w, h, s, rx, ry);
        polyRefs.current[i]?.setAttribute(
          "points",
          `${p0[0].toFixed(1)},${p0[1].toFixed(1)} ${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}`
        );
        const lp = proj(-w + 8, h - 8, s, rx, ry);
        pinRefs.current[i]?.setAttribute("cx", lp[0].toFixed(1));
        pinRefs.current[i]?.setAttribute("cy", lp[1].toFixed(1));
      });
    };

    render(0, 0);
    if (reduced || !stageRef.current) return;

    const el = stageRef.current;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let vx = 0;
    let vy = 0;
    let raf = 0;

    const tick = () => {
      vx = (vx + (tx - cx) * 0.09) * 0.78;
      vy = (vy + (ty - cy) * 0.09) * 0.78;
      cx += vx;
      cy += vy;
      render(cx, cy);
      if (Math.abs(vx) + Math.abs(vy) + Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      kick();
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
      kick();
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      aria-hidden="true"
      className="relative rounded-sm p-4"
      style={{
        backgroundColor: "var(--bg-surface)",
        border: "1px solid var(--border-subtle)",
      }}
    >
      <svg viewBox="0 0 360 236" className="block h-auto w-full" fill="none">
        <g opacity="0.22" stroke="currentColor" strokeWidth="0.6" vectorEffect="non-scaling-stroke">
          <line x1="180" y1="16" x2="180" y2="220" strokeDasharray="2 4" />
          <line x1="24" y1="118" x2="336" y2="118" strokeDasharray="2 4" />
        </g>
        {layers.map((layer, i) => (
          <g key={layer.z}>
            <polygon
              ref={(el) => {
                polyRefs.current[i] = el;
              }}
              fill={layer.accent ? "var(--accent-soft)" : "var(--bg-paper)"}
              fillOpacity={layer.accent ? 0.96 : 0.86}
              stroke={layer.stroke}
              strokeWidth={layer.accent ? 1.3 : 1.05}
              vectorEffect="non-scaling-stroke"
            />
            <circle
              ref={(el) => {
                pinRefs.current[i] = el;
              }}
              r={layer.accent ? 2.2 : 1.6}
              fill={layer.stroke}
            />
          </g>
        ))}
      </svg>
      <div
        className="mt-2 flex items-center justify-between pt-2 text-[10.5px]"
        style={{
          borderTop: "1px solid var(--border-subtle)",
          color: "var(--fg-muted)",
          fontFamily: "var(--font-mono)",
        }}
      >
        <span>COLLAB · CRDT · RUNNER</span>
        <span style={{ color: "var(--accent)" }}>v0.4.0 ↔ v0.50.1</span>
      </div>
    </div>
  );
}

export function AuthGate({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [serverUrl, setServerUrl] = useState(getConfiguredServerUrl);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [ssoProviders, setSsoProviders] = useState<SsoProviderPublic[]>([]);
  const [showGitHubForm, setShowGitHubForm] = useState(false);
  const [githubToken, setGithubToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.listAuthProviders().then((res) => setSsoProviders(res.providers));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      setConfiguredServerUrl(serverUrl);
      const resp =
        mode === "login"
          ? await api.login(email, password)
          : await api.register(
              email,
              displayName,
              password,
              inviteToken.trim() || undefined
            );
      onAuthenticated(resp.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleBrowserStandalone() {
    setBusy(true);
    try {
      const resp = await api.enterStandaloneMode();
      onAuthenticated(resp.user);
    } finally {
      setBusy(false);
    }
  }

  async function handleGitHubTokenSignIn(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      setBrowserStandaloneMode(false);
      const res = await githubStore.signInWithToken(githubToken, "pat");
      setGithubToken("");
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "GitHub sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  const inputStyle = {
    backgroundColor: "var(--bg-paper)",
    border: "1px solid var(--border-subtle)",
    color: "var(--fg-primary)",
  };

  return (
    <div className="auth-backdrop flex h-full w-full overflow-y-auto px-4 py-8 sm:px-8">
      <div
        className="m-auto grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-sm md:grid-cols-[1.08fr_1fr]"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        {/* Left Editorial Panel (Astryx / Zed inspired) */}
        <div
          className="hidden flex-col justify-between p-8 md:flex"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderRight: "1px solid var(--border-subtle)",
          }}
        >
          <div>
            <div className="mb-6 flex items-center gap-2.5">
              <img src="./favicon.svg" alt="" className="h-7 w-7 shrink-0" />
              <span className="text-sm font-semibold tracking-tight">Imladris on Web</span>
            </div>

            <h1
              className="mb-3 text-2xl font-medium leading-tight tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Collaborative authoring for reproducible science.
            </h1>
            <p className="mb-6 text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              Self-hosted browser companion to Imladris v0.50.1 Desktop. Edit Quarto, R, Python, LaTeX, and Lean 4 documents together with zero telemetry.
            </p>

            <HairlineStack />
          </div>

          <ul className="mt-6 space-y-2.5 text-xs" style={{ color: "var(--fg-secondary)" }}>
            <li className="flex items-center gap-2.5">
              <Users className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
              <span>Real-time Yjs CRDT co-authoring &amp; review threads</span>
            </li>
            <li className="flex items-center gap-2.5">
              <TerminalSquare className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--frost-teal)" }} />
              <span>Isolated rootless Python, SQL &amp; Pandoc execution</span>
            </li>
            <li className="flex items-center gap-2.5">
              <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
              <span>KaTeX math, citations &amp; Lean 4 / .ipynb parity</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--success)" }} />
              <span>Air-gapped friendly · ALCOA+ audit logs</span>
            </li>
          </ul>
        </div>

        {/* Right Auth Panel */}
        <div className="p-6 sm:p-8">
          <div className="mb-5 flex items-center gap-3 md:hidden">
            <img src="./favicon.svg" alt="" className="h-8 w-8 shrink-0" />
            <div>
              <h1 className="text-base font-semibold leading-tight">Imladris on Web</h1>
              <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                Scientific Authoring Studio
              </p>
            </div>
          </div>

          <div
            className="mb-5 grid grid-cols-2 gap-1 rounded-sm p-1"
            role="tablist"
            aria-label="Authentication mode"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => setMode("login")}
              className="h-8 rounded-xs px-3 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: mode === "login" ? "var(--accent)" : "transparent",
                color: mode === "login" ? "var(--accent-fg)" : "var(--fg-secondary)",
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => setMode("register")}
              className="h-8 rounded-xs px-3 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: mode === "register" ? "var(--accent)" : "transparent",
                color: mode === "register" ? "var(--accent-fg)" : "var(--fg-secondary)",
              }}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="auth-server-url" className="mb-1 block text-xs font-medium">
                Server URL <span style={{ color: "var(--fg-muted)" }}>(blank for same-origin)</span>
              </label>
              <input
                id="auth-server-url"
                type="url"
                autoComplete="url"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://imladris.example.org"
                className="w-full rounded-xs px-3 py-2 text-xs outline-none"
                style={inputStyle}
              />
            </div>

            {mode === "register" && (
              <div>
                <label htmlFor="auth-display-name" className="mb-1 block text-xs font-medium">
                  Display Name
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="w-full rounded-xs px-3 py-2 text-xs outline-none"
                  style={inputStyle}
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-medium">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="researcher@example.org"
                className="w-full rounded-xs px-3 py-2 text-xs outline-none"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-medium">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xs px-3 py-2 text-xs outline-none"
                style={inputStyle}
              />
            </div>

            {mode === "register" && (
              <div>
                <label htmlFor="auth-invite-token" className="mb-1 block text-xs font-medium">
                  Invite Token <span style={{ color: "var(--fg-muted)" }}>(optional)</span>
                </label>
                <input
                  id="auth-invite-token"
                  type="text"
                  autoComplete="off"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Paste workspace invite token"
                  className="w-full rounded-xs px-3 py-2 text-xs outline-none"
                  style={inputStyle}
                />
              </div>
            )}

            {error && (
              <div
                className="rounded-xs px-3 py-2 text-xs"
                role="alert"
                style={{
                  color: "var(--danger)",
                  border: "1px solid var(--danger)",
                  backgroundColor: "transparent",
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="h-9 w-full rounded-xs px-4 text-xs font-semibold transition-opacity hover:opacity-95 disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {busy
                ? "Please wait..."
                : mode === "login"
                  ? "Sign In to Server"
                  : "Register & Continue"}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1" style={{ backgroundColor: "var(--border-subtle)" }} />
            <span
              className="text-[10px] font-medium uppercase tracking-wider"
              style={{ color: "var(--fg-muted)", fontFamily: "var(--font-mono)" }}
            >
              or continue with
            </span>
            <div className="h-px flex-1" style={{ backgroundColor: "var(--border-subtle)" }} />
          </div>

          <div className="space-y-2">
            {ssoProviders.map((prov) => (
              <a
                key={prov.id}
                href={api.getSsoStartUrl(prov.id)}
                className="ui-control flex h-9 w-full items-center justify-center gap-2 rounded-xs px-4 text-xs font-semibold"
              >
                <span>{prov.protocol === "orcid" ? "ORCID" : prov.protocol.toUpperCase()}</span>
                <span>Sign in with {prov.name}</span>
              </a>
            ))}

            <button
              type="button"
              onClick={() => setShowGitHubForm((v) => !v)}
              disabled={busy}
              className="ui-control flex h-9 w-full items-center justify-center gap-2 rounded-xs px-4 text-xs font-semibold"
            >
              <FolderGit2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
              <span>GitHub Repository Workspace</span>
            </button>

            {showGitHubForm && (
              <form
                onSubmit={handleGitHubTokenSignIn}
                className="space-y-2 rounded-xs p-3"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium">Personal Access Token</span>
                  <a
                    href="https://github.com/settings/tokens/new?scopes=repo,read:user&description=Imladris+on+Web"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                    style={{ color: "var(--accent)" }}
                  >
                    Create Token
                  </a>
                </div>
                <input
                  type="password"
                  autoComplete="off"
                  required
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder="ghp_... or github_pat_..."
                  className="w-full rounded-xs px-2.5 py-1.5 text-xs outline-none"
                  style={inputStyle}
                />
                <button
                  type="submit"
                  disabled={busy || !githubToken.trim()}
                  className="w-full rounded-xs px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  {busy ? "Signing in..." : "Continue with GitHub"}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={handleBrowserStandalone}
              disabled={busy}
              className="ui-control flex h-9 w-full items-center justify-center gap-2 rounded-xs px-4 text-xs font-medium"
            >
              <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--fg-muted)" }} />
              <span>Open Offline Browser Workspace</span>
            </button>
          </div>

          <p
            className="mt-5 text-center text-[11px]"
            style={{ color: "var(--fg-muted)", fontFamily: "var(--font-mono)" }}
          >
            <a
              href="https://github.com/Antux912012/imladris"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-dotted underline-offset-2"
              style={{ color: "var(--fg-primary)" }}
            >
              Imladris v0.50.1
            </a>{" "}
            · Web v0.4.0 · Apache-2.0
          </p>
        </div>
      </div>
    </div>
  );
}
