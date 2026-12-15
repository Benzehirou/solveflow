import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type AiSettings = { model: string; report_model: string; enabled: boolean; max_output_tokens: number };

export async function getAiSettings(): Promise<AiSettings> {
  const defaults: AiSettings = { model: process.env.OPENAI_MODEL || "gpt-5-mini", report_model: process.env.OPENAI_MODEL || "gpt-5-mini", enabled: true, max_output_tokens: 4000 };
  try {
    const { data } = await createAdminClient().from("platform_settings").select("value").eq("key", "ai").maybeSingle();
    return { ...defaults, ...(data?.value ?? {}) };
  } catch { return defaults; }
}
