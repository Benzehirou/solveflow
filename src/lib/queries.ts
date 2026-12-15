import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ProjectListItem = {
  id: string; code: string; name: string; status: string; priority: string; current_stage: number; category: string;
  owner_id: string; organization_id: string | null; department_id: string | null; target_date: string | null; created_at: string; updated_at: string;
  budget: number | null; profiles: { full_name: string; email: string } | null; departments: { name: string } | null;
  stage_records: { stage: number; status: string }[];
};

export async function listProjects(sb: SupabaseClient) {
  const { data } = await sb.from("projects")
    .select("id, code, name, status, priority, current_stage, category, owner_id, organization_id, department_id, target_date, created_at, updated_at, budget, profiles!projects_owner_id_fkey(full_name, email), departments(name), stage_records(stage, status)")
    .order("updated_at", { ascending: false }).limit(500);
  return (data ?? []) as unknown as ProjectListItem[];
}

export const completion = (p: { stage_records: { status: string }[] }) => Math.round((p.stage_records.filter((s) => s.status === "approved").length / 8) * 100);
export const isOverdue = (p: { target_date: string | null; status: string }) => Boolean(p.target_date && p.status !== "completed" && p.status !== "archived" && p.target_date < new Date().toISOString().slice(0, 10));
export const needsAttention = (p: ProjectListItem) => isOverdue(p) || p.stage_records.some((s) => s.status === "awaiting_approval") || (p.priority === "critical" && p.status === "active");
