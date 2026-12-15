import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ProjectAccess } from "./permissions";

export type Profile = {
  id: string; full_name: string; email: string; job_title: string | null; account_type: "individual" | "organization";
  is_platform_admin: boolean; is_suspended: boolean; notification_prefs: Record<string, boolean>; avatar_url: string | null;
};
export type Membership = { organization_id: string; role: "org_admin" | "department_manager" | "project_manager" | "member"; department_id: string | null; organizations: { id: string; name: string; logo_url: string | null; settings: Record<string, unknown> } };

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single<Profile>(),
    supabase.from("organization_members").select("organization_id, role, department_id, organizations(id, name, logo_url, settings)").eq("user_id", user.id),
  ]);
  if (!profile) return null;
  return { supabase, user, profile, memberships: (memberships ?? []) as unknown as Membership[] };
});

/** For pages/actions that require a signed-in, non-suspended user. */
export async function requireUser() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.profile.is_suspended) redirect("/suspended");
  return s;
}

export async function requirePlatformAdmin() {
  const s = await requireUser();
  if (!s.profile.is_platform_admin) redirect("/app");
  return s;
}

/** Resolves access through the database function (authoritative, RLS-consistent). */
export async function getProjectAccess(projectId: string): Promise<ProjectAccess> {
  const s = await getSession();
  if (!s) return null;
  const { data, error } = await s.supabase.rpc("project_access", { p_project: projectId });
  if (error) return null;
  return (data as ProjectAccess) ?? null;
}

export class AuthzError extends Error { status = 403; }
export class NotFoundError extends Error { status = 404; }
