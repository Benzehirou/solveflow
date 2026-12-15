import Link from "next/link";
import { Scale } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, CardBody, EmptyState, PageHeader } from "@/components/ui/primitives";
import { fmtDate } from "@/lib/utils";
import { NewDecision } from "./new-decision";

export const metadata = { title: "Decision Center" };

export default async function Page() {
  const s = await requireUser();
  const { data } = await s.supabase.from("decisions").select("id, title, status, project_id, options, updated_at, projects(name, code)").order("updated_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as unknown as { id: string; title: string; status: string; project_id: string | null; options: unknown[]; updated_at: string; projects: { name: string; code: string } | null }[];
  const orgs = s.memberships.map((m) => ({ id: m.organization_id, name: m.organizations.name }));
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <PageHeader title="Decision Center" description="Compare options with weighted criteria, test sensitivity, and record approved decisions." breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Decisions" }]} actions={<NewDecision orgs={orgs} />} />
      {rows.length ? (
        <Card><CardBody className="divide-y divide-line p-0">
          {rows.map((d) => (
            <Link key={d.id} href={d.project_id ? `/app/projects/${d.project_id}?stage=5` : `/app/decisions/${d.id}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-subtle">
              <Scale className="size-4 text-secondary" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{d.title}</span>
                <span className="text-[12px] text-ink-3">{d.projects ? `Project ${d.projects.code} · ${d.projects.name}` : `Standalone · ${d.options?.length ?? 0} option(s)`}</span></span>
              <Badge tone={d.status === "approved" ? "green" : d.status === "rejected" ? "red" : "amber"}>{d.status}</Badge>
              <span className="text-[12px] text-ink-3">{fmtDate(d.updated_at)}</span>
            </Link>))}
        </CardBody></Card>
      ) : <EmptyState icon={<Scale />} title="No decisions yet" description="Project decisions appear here once Stage V starts. You can also create a standalone decision." />}
    </div>
  );
}
