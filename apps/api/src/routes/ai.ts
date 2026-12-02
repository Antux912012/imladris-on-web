// SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
// SPDX-License-Identifier: Apache-2.0

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { AppDb } from "../db/client.js";
import { requireAuth } from "../auth/rbac.js";

const ChatBody = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string().min(1).max(32000),
      })
    )
    .min(1)
    .max(50),
  provider: z.enum(["local", "cloud"]).default("local"),
  model: z.string().min(1).max(120).optional(),
  temperature: z.number().min(0).max(2).optional(),
  phiLock: z.boolean().optional(),
});

const DirectEditBody = z.object({
  instruction: z.string().min(1).max(8000),
  code: z.string().max(100000),
  language: z.string().min(1).max(40).default("r"),
  quartoOptions: z.array(z.string()).optional(),
  provider: z.enum(["local", "cloud"]).default("local"),
  model: z.string().min(1).max(120).optional(),
  temperature: z.number().min(0).max(2).optional(),
  phiLock: z.boolean().optional(),
});

function splitQuartoOptions(
  code: string,
  explicitOptions?: string[]
): { preservedOptions: string[]; bodyCode: string } {
  const lines = code.replace(/\r\n/g, "\n").split("\n");
  const leadingOpts: string[] = [];
  let idx = 0;
  while (idx < lines.length && /^\s*#\|/.test(lines[idx] ?? "")) {
    leadingOpts.push(lines[idx]!.trim());
    idx++;
  }

  const merged: string[] = [];
  const seen = new Set<string>();
  for (const opt of [...leadingOpts, ...(explicitOptions ?? [])]) {
    const normalized = opt.trim().startsWith("#|")
      ? opt.trim()
      : `#| ${opt.trim()}`;
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      merged.push(normalized);
    }
  }

  return {
    preservedOptions: merged,
    bodyCode: lines.slice(idx).join("\n"),
  };
}

function stripFencesAndOptions(raw: string): string {
  let s = raw.trim();
  const fenceMatch = /^```[A-Za-z0-9_{},\s-]*\n([\s\S]*?)\n```$/.exec(s);
  if (fenceMatch) {
    s = fenceMatch[1]!;
  }
  const lines = s.replace(/\r\n/g, "\n").split("\n");
  let start = 0;
  while (start < lines.length && /^\s*#\|/.test(lines[start] ?? "")) {
    start++;
  }
  return lines.slice(start).join("\n").replace(/\n+$/, "");
}

function summarizeLineDiff(before: string, after: string): string {
  const aLines = before ? before.split("\n") : [];
  const bLines = after ? after.split("\n") : [];
  const aSet = new Set(aLines);
  const bSet = new Set(bLines);
  let added = 0;
  let removed = 0;
  for (const l of bLines) if (!aSet.has(l)) added++;
  for (const l of aLines) if (!bSet.has(l)) removed++;
  return `+${added} / -${removed} lines (${bLines.length} total)`;
}

export async function registerAiRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  app.post("/api/ai/chat", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;

    const parsed = ChatBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid chat payload" });
    }

    if (parsed.data.provider === "cloud" && parsed.data.phiLock) {
      return reply.code(403).send({
        error: "Cloud AI providers are blocked while PHI/HIPAA Lock is enabled",
      });
    }

    if (parsed.data.provider === "cloud" && !config.aiAllowCloud) {
      return reply.code(403).send({
        error: "Cloud AI providers are disabled by server policy (AI_ALLOW_CLOUD=false)",
      });
    }

    if (parsed.data.provider === "local") {
      try {
        const resp = await fetch(`${config.aiLocalUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: parsed.data.model ?? "llama3.2",
            messages: parsed.data.messages,
            stream: false,
            ...(parsed.data.temperature !== undefined
              ? { options: { temperature: parsed.data.temperature } }
              : {}),
          }),
          signal: AbortSignal.timeout(30000),
        });
        if (!resp.ok) {
          return reply.code(502).send({
            error: `Local AI provider returned HTTP ${resp.status}`,
          });
        }
        const data = (await resp.json()) as {
          message?: { content?: string };
          response?: string;
        };
        return reply.send({
          reply: data.message?.content ?? data.response ?? "",
          provider: "local",
        });
      } catch {
        return reply.code(502).send({
          error: "Local Ollama instance unreachable or timed out",
        });
      }
    }

    return reply.code(501).send({
      error: "Cloud AI provider adapter requires server-side API key configuration",
    });
  });

  app.post("/api/ai/direct-edit", async (req, reply) => {
    const user = await requireAuth(req, reply, db, config);
    if (!user) return;

    const parsed = DirectEditBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid direct-edit payload" });
    }

    if (parsed.data.provider === "cloud" && parsed.data.phiLock) {
      return reply.code(403).send({
        error: "Cloud AI providers are blocked while PHI/HIPAA Lock is enabled",
      });
    }

    if (parsed.data.provider === "cloud" && !config.aiAllowCloud) {
      return reply.code(403).send({
        error: "Cloud AI providers are disabled by server policy (AI_ALLOW_CLOUD=false)",
      });
    }

    if (parsed.data.provider !== "local") {
      return reply.code(501).send({
        error: "Cloud AI provider adapter requires server-side API key configuration",
      });
    }

    const { preservedOptions, bodyCode } = splitQuartoOptions(
      parsed.data.code,
      parsed.data.quartoOptions
    );

    const systemPrompt = `You are a scientific coding assistant editing a ${parsed.data.language} code chunk. Return ONLY the updated code body with no markdown fences and no #| Quarto options.`;
    const userPrompt = `Instruction: ${parsed.data.instruction}\n\nCurrent ${parsed.data.language} code:\n${bodyCode}`;

    try {
      const resp = await fetch(`${config.aiLocalUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: parsed.data.model ?? "llama3.2",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          stream: false,
          ...(parsed.data.temperature !== undefined
            ? { options: { temperature: parsed.data.temperature } }
            : {}),
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!resp.ok) {
        return reply.code(502).send({
          error: `Local AI provider returned HTTP ${resp.status}`,
        });
      }
      const data = (await resp.json()) as {
        message?: { content?: string };
        response?: string;
      };
      const rawOutput = data.message?.content ?? data.response ?? "";
      const cleanedBody = stripFencesAndOptions(rawOutput);
      const editedCode =
        preservedOptions.length > 0
          ? `${preservedOptions.join("\n")}\n${cleanedBody}`
          : cleanedBody;
      const diffSummary = summarizeLineDiff(bodyCode, cleanedBody);

      return reply.send({
        editedCode,
        diffSummary,
        preservedOptions,
      });
    } catch {
      return reply.code(502).send({
        error: "Local Ollama instance unreachable or timed out",
      });
    }
  });
}
