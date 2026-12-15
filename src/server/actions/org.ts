"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, must, check, run, ActionError } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { getLimits } from "@/lib/billing/usage";

const uuid = z.string().uuid();
const role = z.enum(["org_admin", "department_manager", "project_manager", "member"]);

async function asOrgAdmin(orgId: string) {
  const s = await authed();
  const m = s.memberships.find((x) => x.organization_id === uuid.parse(orgId));
  if (m?.role !== "org_admin") throw new ActionError("Only organization administrators can do that.");
  return s;
}

export async function createOrganization(name: string) {
  return run(async () => {
    const s = await authed();
    const org = must(await s.supabase.from("organizations").insert({ name: z.string().trim().min(2).max(200).parse(name), created_by: s.user.id }).select("id").single());
    await createAdminClient().from("subscriptions").insert({ organization_id: org.id, plan_id: "free", status: "active" });
    revalidatePath("/app", "layout");
    return org;
  });
}

export async function updateOrganization(orgId: string, patch: { name?: string; require_stage_approval?: boolean; logo_url?: string }) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    const cur = must(await s.supabase.from("organizations").select("settings").eq("id", orgId).single());
    const upd: Record<string, unknown> = {};
    if (patch.name !== undefined) upd.name = z.string().trim().min(2).max(200).parse(patch.name);
    if (patch.logo_url !== undefined) upd.logo_url = z.string().url().max(1000).or(z.literal("")).parse(patch.logo_url) || null;
    if (patch.require_stage_approval !== undefined) upd.settings = { ...(cur.settings ?? {}), require_stage_approval: Boolean(patch.require_stage_approval) };
    check(await s.supabase.from("organizations").update(upd).eq("id", orgId));
    revalidatePath("/app/company");
  });
}

export async function createDepartment(orgId: string, name: string, managerId: string | null) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    check(await s.supabase.from("departments").insert({ organization_id: orgId, name: z.string().trim().min(1).max(200).parse(name), manager_id: managerId ? uuid.parse(managerId) : null }));
    revalidatePath("/app/company");
  });
}

export async function updateDepartment(orgId: string, id: string, name: string, managerId: string | null) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    check(await s.supabase.from("departments").update({ name: z.string().trim().min(1).max(200).parse(name), manager_id: managerId ? uuid.parse(managerId) : null }).eq("id", uuid.parse(id)).eq("organization_id", orgId));
    revalidatePath("/app/company");
  });
}

export async function deleteDepartment(orgId: string, id: string) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    check(await s.supabase.from("departments").delete().eq("id", uuid.parse(id)).eq("organization_id", orgId));
    revalidatePath("/app/company");
  });
}

export async function inviteMember(orgId: string, email: string, r: string, departmentId: string | null) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    const limits = await getLimits(s.user.id);
    const { count } = await s.supabase.from("organization_members").select("*", { count: "exact", head: true }).eq("organization_id", orgId);
    if (limits.members >= 0 && (count ?? 0) >= limits.members) throw new ActionError(`Your plan allows ${limits.members} member(s). Upgrade to invite more people.`);
    const inv = must(await s.supabase.from("invitations").insert({
      organization_id: orgId, email: z.string().trim().toLowerCase().email().parse(email), role: role.parse(r),
      department_id: departmentId ? uuid.parse(departmentId) : null, invited_by: s.user.id,
    }).select("token").single());
    const org = s.memberships.find((m) => m.organization_id === orgId)!.organizations;
    const link = `${env.appUrl}/invite/${inv.token}`;
    const sent = await sendEmail({ to: email, subject: `You're invited to ${org.name} on ${env.appName}`,
      html: `<p>${escape(s.profile.full_name || s.profile.email)} invited you to join <b>${escape(org.name)}</b> on ${env.appName}.</p><p><a href="${link}">Accept invitation</a></p><p>This link expires in 14 days.</p>` });
    revalidatePath("/app/company");
    return { link, emailed: sent };
  });
}

export async function revokeInvitation(orgId: string, id: string) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    check(await s.supabase.from("invitations").delete().eq("id", uuid.parse(id)).eq("organization_id", orgId));
    revalidatePath("/app/company");
  });
}

export async function changeMemberRole(orgId: string, userId: string, r: string, departmentId: string | null) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    if (userId === s.user.id && r !== "org_admin") {
      const { count } = await s.supabase.from("organization_members").select("*", { count: "exact", head: true }).eq("organization_id", orgId).eq("role", "org_admin");
      if ((count ?? 0) <= 1) throw new ActionError("You are the only administrator. Promote someone else first.");
    }
    check(await s.supabase.from("organization_members").update({ role: role.parse(r), department_id: departmentId ? uuid.parse(departmentId) : null }).eq("organization_id", orgId).eq("user_id", uuid.parse(userId)));
    revalidatePath("/app/company");
  });
}

export async function removeMember(orgId: string, userId: string) {
  return run(async () => {
    const s = await asOrgAdmin(orgId);
    if (userId === s.user.id) throw new ActionError("You cannot remove yourself.");
    check(await s.supabase.from("organization_members").delete().eq("organization_id", orgId).eq("user_id", uuid.parse(userId)));
    revalidatePath("/app/company");
  });
}

export async function acceptInvitation(token: string) {
  return run(async () => {
    const s = await authed();
    const { data, error } = await s.supabase.rpc("accept_invitation", { p_token: z.string().min(10).max(100).parse(token) });
    if (error) throw error;
    revalidatePath("/app", "layout");
    return { organizationId: data as string };
  });
}

function escape(s: string) { return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!); }
