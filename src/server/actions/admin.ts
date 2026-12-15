"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, check, run, ActionError } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";

/** Every admin action re-verifies platform-admin status server-side; RLS also restricts these tables. */
async function asPlatformAdmin() {
  const s = await authed();
  if (!s.profile.is_platform_admin) throw new ActionError("Platform administrators only.");
  return s;
}

export async function updatePlan(id: string, patch: { name: string; price_monthly_cents: number | null; stripe_price_id: string; limits: Record<string, number>; is_public: boolean }) {
  return run(async () => {
    const s = await asPlatformAdmin();
    const v = z.object({
      name: z.string().min(1).max(100), price_monthly_cents: z.number().int().min(0).nullable(), stripe_price_id: z.string().max(200),
      limits: z.object({ active_projects: z.number().int().min(-1), ai_requests_per_month: z.number().int().min(-1), storage_mb: z.number().int().min(-1), members: z.number().int().min(-1), file_upload_mb: z.number().int().min(1).max(25) }),
      is_public: z.boolean(),
    }).parse(patch);
    check(await s.supabase.from("plans").update({ ...v, stripe_price_id: v.stripe_price_id || null }).eq("id", id));
    revalidatePath("/admin");
  });
}

export async function updateSetting(key: string, value: Record<string, unknown>) {
  return run(async () => {
    const s = await asPlatformAdmin();
    const k = z.enum(["ai", "registration", "uploads", "branding"]).parse(key);
    check(await s.supabase.from("platform_settings").upsert({ key: k, value, updated_by: s.user.id }));
    await createAdminClient().from("audit_logs").insert({ actor_id: s.user.id, action: "settings.updated", table_name: "platform_settings", record_id: k, new_data: value });
    revalidatePath("/admin");
  });
}

export async function setUserFlags(userId: string, flags: { is_suspended?: boolean; is_platform_admin?: boolean }) {
  return run(async () => {
    const s = await asPlatformAdmin();
    if (userId === s.user.id) throw new ActionError("You cannot change your own administrator flags.");
    check(await s.supabase.from("profiles").update(z.object({ is_suspended: z.boolean().optional(), is_platform_admin: z.boolean().optional() }).parse(flags)).eq("id", z.string().uuid().parse(userId)));
    await createAdminClient().from("audit_logs").insert({ actor_id: s.user.id, action: "user.flags_changed", table_name: "profiles", record_id: userId, new_data: flags });
    revalidatePath("/admin");
  });
}

export async function setSubscriptionPlan(subscriptionId: string, planId: string, customLimits: Record<string, number> | null) {
  return run(async () => {
    const s = await asPlatformAdmin();
    check(await s.supabase.from("subscriptions").update({ plan_id: z.string().parse(planId), custom_limits: customLimits }).eq("id", z.string().uuid().parse(subscriptionId)));
    revalidatePath("/admin");
  });
}

export async function updateSupportStatus(id: string, status: "open" | "in_progress" | "closed") {
  return run(async () => {
    const s = await asPlatformAdmin();
    check(await s.supabase.from("support_requests").update({ status: z.enum(["open", "in_progress", "closed"]).parse(status) }).eq("id", z.string().uuid().parse(id)));
    revalidatePath("/admin");
  });
}
