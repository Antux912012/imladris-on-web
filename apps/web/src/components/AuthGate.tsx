// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState, type FormEvent } from "react";
import { FolderGit2, Globe } from "lucide-react";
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

  return (
    <div
      className="flex h-full w-full overflow-y-auto px-4 py-8 sm:px-6"
      style={{ backgroundColor: "var(--bg-window)" }}
    >
      <div
        className="m-auto w-full max-w-md rounded-2xl p-6 shadow-lg sm:p-7"
        style={{
          backgroundColor: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <div className="mb-5 flex items-center gap-3.5">
          <img
            src="./favicon.svg"
            alt="Imladris on Web"
            className="h-10 w-10 shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight leading-tight">Imladris on Web</h1>
            <p className="mt-0.5 text-xs leading-snug" style={{ color: "var(--fg-muted)" }}>
              Collaborative Scientific Authoring &amp; Execution Studio
            </p>
          </div>
        </div>

        <div
          className="mb-5 grid grid-cols-2 gap-1 rounded-lg p-1"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            border: "1px solid var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setMode("login")}
            className="h-8 rounded-md px-3 text-xs font-medium transition-colors"
            style={{
              backgroundColor: mode === "login" ? "var(--accent)" : "transparent",
              color: mode === "login" ? "var(--accent-fg)" : "var(--fg-primary)",
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className="h-8 rounded-md px-3 text-xs font-medium transition-colors"
            style={{
              backgroundColor: mode === "register" ? "var(--accent)" : "transparent",
              color: mode === "register" ? "var(--accent-fg)" : "var(--fg-primary)",
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="auth-server-url" className="mb-1 block text-xs font-medium">
              Server URL <span style={{ color: "var(--fg-muted)" }}>(leave blank for same-origin)</span>
            </label>
            <input
              id="auth-server-url"
              type="url"
              autoComplete="url"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="https://imladris.example.org"
              className="w-full rounded-lg px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </div>

          {mode === "register" && (
            <div>
              <label htmlFor="auth-display-name" className="mb-1 block text-xs font-medium">Display Name</label>
              <input
                id="auth-display-name"
                type="text"
                autoComplete="name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ada Lovelace"
                className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-medium">Email</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="researcher@example.org"
              className="w-full rounded-lg px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1 block text-xs font-medium">Password</label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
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
                className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-window)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg px-3 py-2 text-xs" style={{ color: "var(--danger)" }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-9 w-full rounded-lg px-4 text-sm font-medium transition-opacity hover:opacity-95 disabled:opacity-60"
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
          <span className="text-[10px] font-medium uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
            or continue with
          </span>
          <div className="h-px flex-1" style={{ backgroundColor: "var(--border-subtle)" }} />
        </div>

        <div className="space-y-2">
          {ssoProviders.map((prov) => (
            <a
              key={prov.id}
              href={api.getSsoStartUrl(prov.id)}
              className="ui-control flex h-9 w-full items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold"
            >
              <span>
                {prov.protocol === "orcid" ? "ORCID" : prov.protocol.toUpperCase()}
              </span>
              <span>Sign in with {prov.name}</span>
            </a>
          ))}
          <button
            type="button"
            onClick={() => setShowGitHubForm((v) => !v)}
            disabled={busy}
            className="ui-control flex h-9 w-full items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold"
          >
            <FolderGit2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
            <span>Sign in with GitHub (Fork / Repo Workspace)</span>
          </button>

          {showGitHubForm && (
            <form
              onSubmit={handleGitHubTokenSignIn}
              className="space-y-2 rounded-lg p-3"
              style={{
                backgroundColor: "var(--bg-window)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium">GitHub Personal Access Token</span>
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
                className="w-full rounded-md px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
              <button
                type="submit"
                disabled={busy || !githubToken.trim()}
                className="w-full rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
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
            className="ui-control flex h-9 w-full items-center justify-center gap-2 rounded-lg px-4 text-xs font-medium"
          >
            <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--fg-muted)" }} />
            <span>Open Browser Workspace (Offline / No Server)</span>
          </button>
        </div>

        <p
          className="mt-5 text-center text-[11px]"
          style={{ color: "var(--fg-muted)" }}
        >
          Sister project to{" "}
          <a
            href="https://github.com/Antux912012/imladris"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline decoration-dotted underline-offset-2"
            style={{ color: "var(--fg-primary)" }}
          >
            Imladris v0.49.3
          </a>{" "}
          (GNOME 51) · Web v0.3.0
        </p>
      </div>
    </div>
  );
}
