import "server-only";
import OpenAI from "openai";
import { zodTextFormat, zodResponseFormat } from "openai/helpers/zod";
import { z as zod } from "zod";
import type { z } from "zod";
import { serverEnv } from "@/lib/env";

export class AiUnavailableError extends Error {
  constructor(msg = "AI is not configured. Set OPENAI_API_KEY, AI_GATEWAY_API_KEY or GEMINI_API_KEY on the server to enable the AI assistant.") { super(msg); }
}
export class AiOutputError extends Error {}

export type StructuredRequest<S extends z.ZodType> = {
  system: string;
  input: string;
  schema: S;
  schemaName: string;
  model?: string;
  maxOutputTokens?: number;
};
export type StructuredResult<T> = { data: T; model: string; inputTokens: number; outputTokens: number };

export interface AiProvider {
  generateStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>>;
}

let client: OpenAI | null = null;

export const DEFAULT_MODEL = "gpt-5-mini";
export const AI_GATEWAY_URL = "https://ai-gateway.vercel.sh/v1";

/**
 * Chooses how to reach the model. A direct OpenAI key wins; otherwise Vercel AI Gateway is used
 * (same Responses API, models addressed as "provider/model", billed through the Vercel account).
 */
export const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
export const GEMINI_DEFAULT_MODEL = "gemini-flash-latest";

export type AiConfig = { apiKey: string; baseURL: string | undefined; model: string; api: "responses" | "chat" };

/**
 * Chooses how to reach the model, in this order:
 * 1. OPENAI_API_KEY: OpenAI directly (Responses API).
 * 2. AI_GATEWAY_API_KEY: Vercel AI Gateway (Responses API, models as "provider/model").
 * 3. GEMINI_API_KEY: Google Gemini through its OpenAI-compatible Chat Completions endpoint
 *    (has a free tier; model from GEMINI_MODEL, default gemini-flash-latest).
 */
export function resolveAiConfig(
  e: { openaiKey: string; aiGatewayKey: string; geminiKey?: string; geminiModel?: string },
  model: string,
): AiConfig | null {
  if (e.openaiKey) return { apiKey: e.openaiKey, baseURL: undefined, model: model.replace(/^openai\//, ""), api: "responses" };
  if (e.aiGatewayKey) return { apiKey: e.aiGatewayKey, baseURL: AI_GATEWAY_URL, model: model.includes("/") ? model : `openai/${model}`, api: "responses" };
  if (e.geminiKey) return { apiKey: e.geminiKey, baseURL: GEMINI_URL, model: e.geminiModel || GEMINI_DEFAULT_MODEL, api: "chat" };
  return null;
}

export const openAiProvider: AiProvider = {
  async generateStructured(req) {
    const e = serverEnv();
    const cfg = resolveAiConfig(e, req.model || e.openaiModel || DEFAULT_MODEL);
    if (!cfg) throw new AiUnavailableError();
    client ??= new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 50_000, maxRetries: 1 });
    const model = cfg.model;

    let raw: unknown;
    let inputTokens = 0;
    let outputTokens = 0;
    if (cfg.api === "responses") {
      const res = await client.responses.parse({
        model,
        instructions: req.system,
        input: req.input,
        max_output_tokens: req.maxOutputTokens ?? 4000,
        text: { format: zodTextFormat(req.schema, req.schemaName) },
      });
      raw = res.output_parsed ?? safeJson(res.output_text);
      inputTokens = res.usage?.input_tokens ?? 0;
      outputTokens = res.usage?.output_tokens ?? 0;
    } else {
      const res = await chatJson(client, model, req);
      raw = safeJson(res.choices[0]?.message?.content ?? undefined);
      inputTokens = res.usage?.prompt_tokens ?? 0;
      outputTokens = res.usage?.completion_tokens ?? 0;
    }

    // Defense in depth: validate again with our own schema, never trust the SDK/model blindly.
    const parsed = req.schema.safeParse(raw);
    if (!parsed.success) throw new AiOutputError("The AI returned an invalid response. Please try again.");
    return { data: parsed.data, model, inputTokens, outputTokens };
  },
};

/**
 * Chat Completions with a strict JSON schema. Some OpenAI-compatible providers accept only part of
 * JSON Schema; if the schema is refused (HTTP 400) we retry in plain JSON mode with the schema in the
 * instructions. Either way the result is re-validated with zod by the caller.
 */
async function chatJson<S extends z.ZodType>(client: OpenAI, model: string, req: StructuredRequest<S>) {
  const messages = (system: string) => [
    { role: "system" as const, content: system },
    { role: "user" as const, content: req.input },
  ];
  const max_tokens = req.maxOutputTokens ?? 4000;
  try {
    return await client.chat.completions.create({
      model,
      messages: messages(req.system),
      max_tokens,
      response_format: zodResponseFormat(req.schema, req.schemaName),
    });
  } catch (err) {
    if (!(err instanceof OpenAI.APIError) || err.status !== 400) throw err;
    const schemaText = JSON.stringify(zod.toJSONSchema(req.schema));
    return client.chat.completions.create({
      model,
      messages: messages(`${req.system}\n\nRespond with a single JSON object only, matching this JSON Schema exactly:\n${schemaText}`),
      max_tokens,
      response_format: { type: "json_object" },
    });
  }
}

function safeJson(text: string | undefined) {
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

// Allows tests to inject a provider.
let active: AiProvider = openAiProvider;
export const getProvider = () => active;
export const setProviderForTests = (p: AiProvider) => { active = p; };
