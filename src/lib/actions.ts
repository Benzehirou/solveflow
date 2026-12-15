import "server-only";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export class ActionError extends Error {}

/** Convert database / unknown errors into safe user-facing messages (no internals leaked). */
export function toMessage(e: unknown): string {
  if (e instanceof ActionError) return e.message;
  const err = e as { code?: string; message?: string };
  const msg = err?.message ?? "";
  if (msg.includes("plan_limit")) return msg.replace(/^.*plan_limit:\s*/, "") + " Upgrade your plan to continue.";
  if (msg.includes("stage_transition:")) return msg.replace(/^.*stage_transition:\s*/, "");
  if (msg.includes("decision_approval:")) return msg.replace(/^.*decision_approval:\s*/, "");
  if (msg.includes("stage_approval:")) return msg.replace(/^.*stage_approval:\s*/, "");
  if (msg.includes("invitation_")) return "This invitation is invalid, expired, or for a different email address.";
  if (err?.code === "42501" || msg.includes("row-level security")) return "You don't have permission to do that.";
  if (err?.code === "23505") return "That already exists.";
  if (err?.code === "23514") return "Some values are not valid.";
  if (err?.code === "PGRST116") return "Not found or you don't have access.";
  console.error("[action]", e);
  return "Something went wrong. Please try again.";
}

export async function authed() {
  const s = await getSession();
  if (!s) throw new ActionError("Please sign in again.");
  if (s.profile.is_suspended) throw new ActionError("Your account is suspended.");
  return s;
}

export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: toMessage(e) };
  }
}

/** Throws on Supabase error results. */
export function must<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw res.error;
  if (res.data === null || res.data === undefined) throw Object.assign(new Error("Not found"), { code: "PGRST116" });
  return res.data as NonNullable<T>;
}

export async function requireProjectAccess(projectId: string, level: "view" | "edit" | "manage") {
  const s = await authed();
  const { data } = await s.supabase.rpc("project_access", { p_project: projectId });
  const order = { view: 1, edit: 2, manage: 3 } as const;
  if (!data || order[data as keyof typeof order] < order[level]) {
    throw new ActionError(level === "manage" ? "Only project managers can do that." : "You don't have permission to do that.");
  }
  return s;
}

export async function logActivity(supabase: Awaited<ReturnType<typeof authed>>["supabase"], userId: string, projectId: string | null, action: string, details: Record<string, unknown> = {}) {
  await supabase.from("activity_logs").insert({ project_id: projectId, actor_id: userId, action, details });
}

/** For writes without a returned row: throws only on error. */
export function check(res: { error: unknown }): void {
  if (res.error) throw res.error;
}
