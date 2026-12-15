import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { buildReportContent } from "@/lib/reports/service";
import { renderReportDocx } from "@/lib/reports/docx";
import { recordUsage, logError } from "@/lib/billing/usage";

export const maxDuration = 60;

export async function GET(_req: Request, ctx: RouteContext<"/api/reports/[id]/docx">) {
  const { id } = await ctx.params;
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  try {
    const { report, content } = await buildReportContent(s.supabase, id);
    const pdf = await renderReportDocx(content);
    await recordUsage({ userId: s.user.id, metric: "report_export", projectId: report.project_id, meta: { format: "docx" } });
    return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename="${slug(report.title)}.docx"`, "Cache-Control": "private, no-store" } });
  } catch (e) {
    if ((e as Error).message === "Report not found") return NextResponse.json({ error: "Not found" }, { status: 404 });
    await logError("report.docx", e, { id });
    return NextResponse.json({ error: "Could not generate Word document." }, { status: 500 });
  }
}
const slug = (t: string) => t.replace(/[^\w\-]+/g, "_").slice(0, 80);
