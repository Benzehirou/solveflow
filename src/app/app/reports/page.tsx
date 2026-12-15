import Link from "next/link";
import { FileText } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, CardBody, EmptyState, PageHeader } from "@/components/ui/primitives";
import { REPORT_FORMATS, type ReportFormat } from "@/lib/reports/types";
import { fmtDate } from "@/lib/utils";
import { NewReport } from "./new-report";

export const metadata = { title: "Reports" };

export default async function Page({ searchParams }: PageProps<"/app/reports">) {
  const sp = await searchParams;
  const s = await requireUser();
  const [{ data: reports }, { data: projects }] = await Promise.all([
    s.supabase.from("reports").select("id, title, format, updated_at, share_token, projects(name, code), report_versions(version, is_final)").order("updated_at", { ascending: false }).limit(200),
    s.supabase.from("projects").select("id, name, code").neq("status", "archived").order("updated_at", { ascending: false }).limit(200),
  ]);
  const rows = (reports ?? []) as unknown as { id: string; title: string; format: ReportFormat; updated_at: string; share_token: string | null; projects: { name: string; code: string } | null; report_versions: { version: number; is_final: boolean }[] }[];
  const orgName = s.memberships[0]?.organizations.name ?? "";
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <PageHeader title="Reports" description="Professional reports assembled from your saved project data." breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Reports" }]}
        actions={<NewReport projects={projects ?? []} defaultProject={typeof sp.project === "string" ? sp.project : undefined} defaults={{ company_name: orgName, author: s.profile.full_name ?? "" }} />} />
      {rows.length ? (
        <Card><CardBody className="divide-y divide-line p-0">{rows.map((r) => {
          const latest = r.report_versions.slice().sort((a, b) => b.version - a.version)[0];
          return (
            <Link key={r.id} href={`/app/reports/${r.id}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-subtle">
              <FileText className="size-4 text-primary" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{r.title}</span><span className="text-[12px] text-ink-3">{r.projects?.code} · {r.projects?.name} · {REPORT_FORMATS[r.format]?.label}</span></span>
              {r.share_token ? <Badge tone="purple">Shared</Badge> : null}
              <Badge tone={latest?.is_final ? "green" : "gray"}>{latest?.is_final ? `Final v${latest.version}` : `Draft v${latest?.version ?? 1}`}</Badge>
              <span className="text-[12px] text-ink-3">{fmtDate(r.updated_at)}</span>
            </Link>);
        })}</CardBody></Card>
      ) : <EmptyState icon={<FileText />} title="No reports yet" description="Create a report from any project. Sections with missing data are clearly flagged — nothing is invented." />}
    </div>
  );
}
