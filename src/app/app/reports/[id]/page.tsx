import { notFound } from "next/navigation";
import { requireUser, getProjectAccess } from "@/lib/auth/session";
import { buildReportContent } from "@/lib/reports/service";
import { PageHeader } from "@/components/ui/primitives";
import { REPORT_FORMATS, type ReportFormat } from "@/lib/reports/types";
import { ReportEditor } from "./editor";
import { env } from "@/lib/env";

export default async function Page({ params }: PageProps<"/app/reports/[id]">) {
  const { id } = await params;
  const s = await requireUser();
  const { data: exists } = await s.supabase.from("reports").select("id").eq("id", id).maybeSingle();
  if (!exists) notFound();
  const { report, content } = await buildReportContent(s.supabase, id);
  const access = await getProjectAccess(report.project_id);
  const { data: versions } = await s.supabase.from("report_versions").select("version, is_final, created_at").eq("report_id", id).order("version", { ascending: false });
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 print:p-0">
      <div className="print:hidden"><PageHeader title={report.title} description={REPORT_FORMATS[report.format as ReportFormat]?.label} breadcrumbs={[{ label: "Reports", href: "/app/reports" }, { label: report.title }]} /></div>
      <ReportEditor reportId={id} projectId={report.project_id} content={content} canEdit={access === "manage" || access === "edit"} versions={versions ?? []}
        share={{ token: report.share_token, expires: report.share_expires_at, base: env.appUrl }} />
    </div>
  );
}
