import { completion, isOverdue, needsAttention, type ProjectListItem } from "@/lib/queries";
import type { ProjectRow } from "@/components/app/project-list";

export const toRows = (projects: ProjectListItem[]): ProjectRow[] => projects.map((p) => ({
  id: p.id, code: p.code, name: p.name, status: p.status, priority: p.priority, current_stage: p.current_stage,
  owner: p.profiles?.full_name || p.profiles?.email || "—", completion: completion(p), overdue: isOverdue(p), attention: needsAttention(p),
  target_date: p.target_date, updated_at: p.updated_at, created_at: p.created_at, department: p.departments?.name ?? null,
  awaiting: p.stage_records.some((s) => s.status === "awaiting_approval"),
}));
