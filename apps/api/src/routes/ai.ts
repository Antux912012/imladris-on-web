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

function scrubPhiPii(text: string): string {
  return text
    .replace(/\bhttps?:\/\/[^\s"'<>]+/gi, "[REDACTED-URL]")
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED-SSN]")
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED-EMAIL]")
    .replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, "[REDACTED-PHONE]")
    .replace(/\bMRN[:\s#-]*[A-Za-z0-9-]{5,}\b/gi, "[REDACTED-MRN]")
    .replace(/\b(?:19|20)\d{2}[-/](?:0?[1-9]|1[0-2])[-/](?:0?[1-9]|[12]\d|3[01])\b/g, "[REDACTED-DATE]")
    .replace(/\b(?:0?[1-9]|1[0-2])[-/](?:0?[1-9]|[12]\d|3[01])[-/](?:19|20)\d{2}\b/g, "[REDACTED-DATE]")
    .replace(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, "[REDACTED-IP]")
    .replace(/\b(?:ZIP|Postal)(?:\s*Code)?[:\s#-]*\d{5}(?:-\d{4})?\b/gi, "[REDACTED-ZIP]");
}

async function callAiModel(
  config: AppConfig,
  provider: "local" | "cloud",
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  model?: string,
  temperature?: number
): Promise<string> {
  if (provider === "local") {
    const resp = await fetch(`${config.aiLocalUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: model ?? "llama3.2",
        messages,
        stream: false,
        ...(temperature !== undefined ? { options: { temperature } } : {}),
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!resp.ok) {
      throw new Error(`Local AI provider returned HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      message?: { content?: string };
      response?: string;
    };
    return data.message?.content ?? data.response ?? "";
  }

  const apiKey = process.env.AI_CLOUD_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Cloud AI requires AI_CLOUD_API_KEY on the server");
  }
  const cloudProvider = (process.env.AI_CLOUD_PROVIDER ?? "openai").toLowerCase();
  if (cloudProvider === "anthropic") {
    const sys = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const nonSys = messages.filter((m) => m.role !== "system");
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: model ?? "claude-3-5-sonnet-latest",
        max_tokens: 2048,
        ...(sys ? { system: sys } : {}),
        messages: nonSys,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!resp.ok) throw new Error(`Anthropic API returned HTTP ${resp.status}`);
    const data = (await resp.json()) as { content?: Array<{ text?: string }> };
    return data.content?.[0]?.text ?? "";
  }

  const baseUrl = (process.env.AI_CLOUD_URL ?? "https://api.openai.com/v1").replace(/\/+$/, "");
  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model ?? process.env.AI_CLOUD_MODEL ?? "gpt-4o-mini",
      messages,
      ...(temperature !== undefined ? { temperature } : {}),
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!resp.ok) throw new Error(`Cloud AI API returned HTTP ${resp.status}`);
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

export async function registerAiRoutes(
  app: FastifyInstance,
  db: AppDb,
  config: AppConfig
): Promise<void> {
  app.post(
    "/api/ai/chat",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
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

      if (parsed.data.provider === "cloud" && (config.airGappedMode || !config.aiAllowCloud)) {
        return reply.code(403).send({
          error: "Cloud AI providers are disabled by server policy",
        });
      }

      const safeMessages = parsed.data.phiLock
        ? parsed.data.messages.map((m) => ({ ...m, content: scrubPhiPii(m.content) }))
        : parsed.data.messages;

      try {
        const replyText = await callAiModel(
          config,
          parsed.data.provider,
          safeMessages,
          parsed.data.model,
          parsed.data.temperature
        );
        return reply.send({
          reply: replyText,
          provider: parsed.data.provider,
        });
      } catch (err) {
        return reply.code(502).send({
          error: err instanceof Error ? err.message : "AI provider unreachable",
        });
      }
    }
  );

  app.post(
    "/api/ai/direct-edit",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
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

      if (parsed.data.provider === "cloud" && (config.airGappedMode || !config.aiAllowCloud)) {
        return reply.code(403).send({
          error: "Cloud AI providers are disabled by server policy",
        });
      }

      const { preservedOptions, bodyCode } = splitQuartoOptions(
        parsed.data.code,
        parsed.data.quartoOptions
      );

      const safeInstruction = parsed.data.phiLock
        ? scrubPhiPii(parsed.data.instruction)
        : parsed.data.instruction;
      const safeBodyCode = parsed.data.phiLock ? scrubPhiPii(bodyCode) : bodyCode;

      const systemPrompt = `You are a scientific coding assistant editing a ${parsed.data.language} code chunk. Return ONLY the updated code body with no markdown fences and no #| Quarto options.`;
      const userPrompt = `Instruction: ${safeInstruction}\n\nCurrent ${parsed.data.language} code:\n${safeBodyCode}`;

      try {
        const rawOutput = await callAiModel(
          config,
          parsed.data.provider,
          [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          parsed.data.model,
          parsed.data.temperature
        );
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
      } catch (err) {
        return reply.code(502).send({
          error: err instanceof Error ? err.message : "AI provider unreachable",
        });
      }
    }
  );
}
