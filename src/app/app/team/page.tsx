import Link from "next/link";
import { Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { Avatar, Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { ORG_ROLE_LABELS, PROJECT_ROLE_LABELS } from "@/lib/auth/permissions";

export const metadata = { title: "Team" };

export default async function Page() {
  const s = await requireUser();
  const orgIds = s.memberships.map((m) => m.organization_id);
  const [{ data: orgMembers }, { data: projMembers }, { data: tasks }] = await Promise.all([
    orgIds.length ? s.supabase.from("organization_members").select("user_id, role, organization_id, departments(name), profiles(full_name, email, job_title)").in("organization_id", orgIds) : Promise.resolve({ data: [] }),
    s.supabase.from("project_members").select("user_id, role, project_id, projects(name, code), profiles(full_name, email, job_title)"),
    s.supabase.from("implementation_tasks").select("assignee_id, status, due_date").neq("status", "done"),
  ]);
  type Prof = { full_name: string; email: string; job_title: string | null } | null;
  const people = new Map<string, { id: string; name: string; email: string; title: string; orgs: string[]; projects: { id: string; label: string; role: string }[] }>();
  const get = (id: string, p: Prof) => { if (!people.has(id)) people.set(id, { id, name: p?.full_name || p?.email || "—", email: p?.email ?? "", title: p?.job_title ?? "", orgs: [], projects: [] }); return people.get(id)!; };
  for (const m of (orgMembers ?? []) as unknown as { user_id: string; role: keyof typeof ORG_ROLE_LABELS; organization_id: string; departments: { name: string } | null; profiles: Prof }[]) {
    const org = s.memberships.find((x) => x.organization_id === m.organization_id)?.organizations.name ?? "";
    get(m.user_id, m.profiles).orgs.push(`${ORG_ROLE_LABELS[m.role]} · ${org}${m.departments ? ` · ${m.departments.name}` : ""}`);
  }
  for (const m of (projMembers ?? []) as unknown as { user_id: string; role: keyof typeof PROJECT_ROLE_LABELS; project_id: string; projects: { name: string; code: string } | null; profiles: Prof }[]) {
    get(m.user_id, m.profiles).projects.push({ id: m.project_id, label: m.projects ? `${m.projects.code} ${m.projects.name}` : m.project_id, role: PROJECT_ROLE_LABELS[m.role] });
  }
  const today = new Date().toISOString().slice(0, 10);
  const open = (id: string) => (tasks ?? []).filter((t) => t.assignee_id === id);
  const list = [...people.values()].sort((a, b) => (a.id === s.user.id ? -1 : b.id === s.user.id ? 1 : a.name.localeCompare(b.name)));
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <PageHeader title="Team" description="People you work with across your organizations and projects, and their open workload." breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Team" }]}
        actions={s.memberships.some((m) => m.role === "org_admin") ? <Link href="/app/company" className={buttonVariants({ variant: "secondary" })}>Manage organization</Link> : null} />
      {list.length ? <div className="grid gap-4 md:grid-cols-2">{list.map((p) => {
        const t = open(p.id); const late = t.filter((x) => x.due_date && x.due_date < today).length;
        return (
          <Card key={p.id}><CardHeader title={<span className="flex items-center gap-3"><Avatar name={p.name} />{p.name}{p.id === s.user.id ? <Badge>You</Badge> : null}</span>} description={[p.title, p.email].filter(Boolean).join(" · ")}
            action={<span className="text-right text-[12px]"><b className="block text-base tabular-nums">{t.length}</b>open tasks{late ? <span className="block text-danger">{late} overdue</span> : null}</span>} />
            <CardBody className="space-y-2 text-[12.5px]">
              {p.orgs.map((o) => <p key={o} className="text-ink-2">{o}</p>)}
              {p.projects.length ? <div className="flex flex-wrap gap-1.5">{p.projects.slice(0, 8).map((x) => <Link key={x.id} href={`/app/projects/${x.id}`}><Badge tone="blue">{x.label} · {x.role}</Badge></Link>)}{p.projects.length > 8 ? <Badge>+{p.projects.length - 8}</Badge> : null}</div> : null}
            </CardBody></Card>);
      })}</div> : <EmptyState icon={<Users />} title="No team yet" description="Create an organization or add members to a project to collaborate." />}
    </div>
  );
}
