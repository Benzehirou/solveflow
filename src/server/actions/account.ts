"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, must, check, run } from "@/lib/actions";

export async function updateProfile(patch: { full_name: string; job_title: string }) {
  return run(async () => {
    const s = await authed();
    const v = z.object({ full_name: z.string().trim().min(2).max(200), job_title: z.string().trim().max(200) }).parse(patch);
    check(await s.supabase.from("profiles").update({ full_name: v.full_name, job_title: v.job_title || null }).eq("id", s.user.id));
    revalidatePath("/app", "layout");
  });
}

export async function updateNotificationPrefs(prefs: Record<string, boolean>) {
  return run(async () => {
    const s = await authed();
    const v = z.object({ email: z.boolean(), in_app: z.boolean(), deadlines: z.boolean(), approvals: z.boolean() }).parse(prefs);
    check(await s.supabase.from("profiles").update({ notification_prefs: v }).eq("id", s.user.id));
    revalidatePath("/app/settings");
  });
}

export async function createTemplate(input: { name: string; description: string; category: string; organization_id: string | null; content: Record<string, unknown> }) {
  return run(async () => {
    const s = await authed();
    const v = z.object({
      name: z.string().trim().min(2).max(200), description: z.string().max(2000), category: z.string().max(100), organization_id: z.string().uuid().nullable(),
      content: z.object({ questions: z.array(z.string().max(500)).max(30), kpis: z.array(z.string().max(200)).max(20), tools: z.array(z.string()).max(10),
        data_collection: z.array(z.string().max(300)).max(20), root_cause_categories: z.array(z.string().max(100)).max(12),
        criteria: z.array(z.object({ key: z.string(), label: z.string(), weight: z.number(), direction: z.enum(["benefit", "cost"]) })).max(12) }),
    }).parse(input);
    return must(await s.supabase.from("templates").insert({ ...v, category: v.category || "Custom", owner_id: s.user.id }).select("id").single());
  });
}

export async function deleteTemplate(id: string) {
  return run(async () => {
    const s = await authed();
    check(await s.supabase.from("templates").delete().eq("id", z.string().uuid().parse(id)).eq("owner_id", s.user.id));
    revalidatePath("/app/templates");
  });
}
