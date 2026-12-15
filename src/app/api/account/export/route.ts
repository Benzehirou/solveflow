import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";

/** GDPR/UAE PDPL-style data export of everything the user owns or authored (RLS-scoped). */
export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const sb = s.supabase;
  const { data: projects } = await sb.from("projects").select("*").eq("owner_id", s.user.id);
  const ids = (projects ?? []).map((p) => p.id);
  const per = async (table: string) => ids.length ? (await sb.from(table).select("*").in("project_id", ids)).data ?? [] : [];
  const tables = ["problem_definitions", "stage_records", "data_sources", "data_findings", "analyses", "root_causes", "solutions", "decisions", "implementation_tasks", "task_dependencies", "risks", "kpis", "kpi_measurements", "test_results", "improvement_reviews", "ai_messages", "ai_recommendations", "reports", "comments"];
  const projectData: Record<string, unknown[]> = {};
  for (const t of tables) projectData[t] = await per(t);
  const [notifications, usage, memberships, decisions] = await Promise.all([
    sb.from("notifications").select("*").eq("user_id", s.user.id),
    sb.from("usage_records").select("*").eq("user_id", s.user.id),
    sb.from("organization_members").select("*").eq("user_id", s.user.id),
    sb.from("decisions").select("*").eq("owner_id", s.user.id).is("project_id", null),
  ]);
  const body = JSON.stringify({ exported_at: new Date().toISOString(), profile: s.profile, memberships: memberships.data, projects, ...projectData,
    standalone_decisions: decisions.data, notifications: notifications.data, usage: usage.data }, null, 2);
  await sb.from("activity_logs").insert({ actor_id: s.user.id, action: "account.exported" });
  return new NextResponse(body, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="solveflow-export-${new Date().toISOString().slice(0, 10)}.json"` } });
}
