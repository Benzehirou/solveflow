import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildReportContent } from "@/lib/reports/service";
import { ReportView } from "@/components/report-view";
import { isSupabaseConfigured, env } from "@/lib/env";

export const metadata = { title: "Shared report", robots: { index: false, follow: false } };

/** Public read-only report. The token is 24 random bytes; expiry is enforced here. Only the report itself is exposed. */
export default async function Page({ params }: PageProps<"/share/[token]">) {
  const { token } = await params;
  if (!isSupabaseConfigured() || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();
  const admin = createAdminClient();
  const { data: r } = await admin.from("reports").select("id, share_expires_at").eq("share_token", token).maybeSingle();
  if (!r || !r.share_expires_at || new Date(r.share_expires_at) < new Date()) notFound();
  const { content } = await buildReportContent(admin, r.id, { useSnapshot: true });
  return (
    <main className="min-h-dvh bg-subtle px-4 py-10 print:bg-white print:p-0">
      <ReportView content={content} />
      <p className="mt-6 text-center text-[11.5px] text-ink-3 print:hidden">Shared read-only via {env.appName}. Link expires {new Date(r.share_expires_at).toLocaleDateString("en-GB")}.</p>
    </main>
  );
}
