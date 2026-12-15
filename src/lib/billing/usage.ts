import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { FREE_LIMITS, monthStart, withinLimit, type PlanLimits } from "./plans";

export class LimitError extends Error { status = 402; }
export class RateLimitError extends Error { status = 429; }

export async function getLimits(userId: string): Promise<PlanLimits> {
  const admin = createAdminClient();
  const { data } = await admin.rpc("effective_limits", { p_user: userId });
  return { ...FREE_LIMITS, ...(data as Partial<PlanLimits> | null ?? {}) };
}

export async function monthlyUsage(userId: string, metric: "ai_request" | "ai_tokens" | "storage_bytes" | "report_export") {
  const admin = createAdminClient();
  const { data } = await admin.from("usage_records").select("quantity").eq("user_id", userId).eq("metric", metric).gte("created_at", metric === "storage_bytes" ? "1970-01-01" : monthStart());
  return (data ?? []).reduce((a, r) => a + Number(r.quantity), 0);
}

export async function assertAiAllowed(userId: string) {
  const admin = createAdminClient();
  const ok = await admin.rpc("check_rate_limit", { p_key: `ai:${userId}`, p_limit: 20, p_window_seconds: 60 });
  if (ok.data === false) throw new RateLimitError("Too many AI requests. Please wait a minute and try again.");
  const [limits, used] = await Promise.all([getLimits(userId), monthlyUsage(userId, "ai_request")]);
  if (!withinLimit(used, limits.ai_requests_per_month)) {
    throw new LimitError(`You have used all ${limits.ai_requests_per_month} AI requests included in your plan this month. Upgrade to continue.`);
  }
}

export async function assertStorageAllowed(userId: string, addBytes: number) {
  const [limits, used] = await Promise.all([getLimits(userId), monthlyUsage(userId, "storage_bytes")]);
  if (addBytes > limits.file_upload_mb * 1024 * 1024) throw new LimitError(`Files on your plan are limited to ${limits.file_upload_mb} MB.`);
  if (limits.storage_mb >= 0 && used + addBytes > limits.storage_mb * 1024 * 1024) throw new LimitError("Storage limit reached for your plan.");
}

export async function recordUsage(rec: { userId: string; metric: "ai_request" | "ai_tokens" | "storage_bytes" | "report_export"; quantity?: number; projectId?: string | null; meta?: Record<string, unknown> }) {
  const admin = createAdminClient();
  await admin.from("usage_records").insert({ user_id: rec.userId, metric: rec.metric, quantity: rec.quantity ?? 1, project_id: rec.projectId ?? null, meta: rec.meta ?? {} });
}

export async function logError(source: string, err: unknown, context: Record<string, unknown> = {}) {
  try {
    const admin = createAdminClient();
    await admin.from("error_events").insert({ source, message: err instanceof Error ? err.message : String(err), context });
  } catch { /* never throw from the error logger */ }
  console.error(`[${source}]`, err);
}
