import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assembleReport, mergeEdits } from "./assemble";
import { loadReportData } from "./load";
import type { ReportContent, ReportFormat } from "./types";

/** Fresh content from live project data, with the latest saved edits layered on top. */
export async function buildReportContent(sb: SupabaseClient, reportId: string, opts: { useSnapshot?: boolean } = {}) {
  const { data: report, error } = await sb.from("reports").select("*").eq("id", reportId).single();
  if (error || !report) throw new Error("Report not found");
  const { data: latest } = await sb.from("report_versions").select("*").eq("report_id", reportId).order("version", { ascending: false }).limit(1).maybeSingle();
  if (opts.useSnapshot && latest?.is_final) return { report, content: latest.content as ReportContent, version: latest.version as number };
  const data = await loadReportData(sb, report.project_id);
  const branding = (report.branding ?? {}) as { company_name?: string; logo_url?: string; author?: string };
  const approval = data.decision?.status === "approved"
    ? `Decision approved ${new Date(data.decision.approved_at).toLocaleDateString("en-GB")} by ${data.members.find((m) => m.id === data.decision.approved_by)?.name ?? "an authorized approver"}`
    : null;
  const fresh = assembleReport(data, report.format as ReportFormat, {
    title: report.title, project_code: data.project.code, project_name: data.project.name, organization: data.orgName,
    company_name: branding.company_name || data.orgName, logo_url: branding.logo_url || null, author: branding.author || "Project team",
    report_date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), approval, version: (latest?.version ?? 0) + (latest?.is_final ? 1 : 0) || 1,
  });
  return { report, content: mergeEdits(fresh, latest?.content as ReportContent | undefined), version: latest?.version ?? 1 };
}
