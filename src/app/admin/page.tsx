import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardBody, CardHeader, Stat, Badge, Input } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { SimpleBars } from "@/components/charts";
import { monthStart } from "@/lib/billing/plans";
import { fmtDate, cn } from "@/lib/utils";
import { UserFlags, PlanEditor, SettingEditor, SupportStatus, SubscriptionPlan } from "./controls";

const TABS = [["overview", "Overview"], ["users", "Users"], ["organizations", "Organizations"], ["plans", "Plans"], ["settings", "Settings"], ["support", "Support"], ["errors", "Errors"]] as const;

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const tab = (typeof sp.tab === "string" ? sp.tab : "overview") as (typeof TABS)[number][0];
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const s = await requirePlatformAdmin();
  const db = createAdminClient();
  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-card)]">{TABS.map(([k, l]) => (
        <Link key={k} href={`/admin?tab=${k}`} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-medium", tab === k ? "bg-ink text-white" : "text-ink-2 hover:bg-subtle")}>{l}</Link>))}</nav>
      {tab === "overview" ? <Overview db={db} /> : null}
      {tab === "users" ? <Users db={db} q={q} me={s.user.id} /> : null}
      {tab === "organizations" ? <Orgs db={db} /> : null}
      {tab === "plans" ? <Plans db={db} /> : null}
      {tab === "settings" ? <Settings db={db} /> : null}
      {tab === "support" ? <Support db={db} /> : null}
      {tab === "errors" ? <Errors db={db} /> : null}
    </div>
  );
}
type DB = ReturnType<typeof createAdminClient>;

async function Overview({ db }: { db: DB }) {
  const count = async (t: string, f?: (q: any) => any) => { let qq: any = db.from(t).select("*", { count: "exact", head: true }); if (f) qq = f(qq); return (await qq).count ?? 0; }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const ms = monthStart();
  const [users, orgs, projects, active, completed, paid] = await Promise.all([count("profiles"), count("organizations"), count("projects"), count("projects", (x) => x.eq("status", "active")), count("projects", (x) => x.eq("status", "completed")), count("subscriptions", (x) => x.neq("plan_id", "free").in("status", ["active", "trialing"]))]);
  const { data: usage } = await db.from("usage_records").select("metric, quantity, meta").gte("created_at", ms).limit(50000);
  const ai = (usage ?? []).filter((u) => u.metric === "ai_request");
  const tokens = (usage ?? []).filter((u) => u.metric === "ai_tokens").reduce((a, u) => a + Number(u.quantity), 0);
  const { data: storage } = await db.from("usage_records").select("quantity").eq("metric", "storage_bytes").limit(100000);
  const bytes = (storage ?? []).reduce((a, u) => a + Number(u.quantity), 0);
  const byWorkflow = Object.entries(ai.reduce<Record<string, number>>((a, u) => { const w = String((u.meta as { workflow?: string })?.workflow ?? "chat"); a[w] = (a[w] ?? 0) + 1; return a; }, {})).map(([name, value]) => ({ name, value }));
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Users" value={users} /><Stat label="Organizations" value={orgs} /><Stat label="Projects" value={projects} hint={`${active} active · ${completed} completed`} /><Stat label="Paid subscriptions" value={paid} />
        <Stat label="AI requests this month" value={ai.length} /><Stat label="AI tokens this month" value={tokens.toLocaleString()} /><Stat label="Storage used" value={`${(bytes / 1048576).toFixed(1)} MB`} />
      </div>
      <Card><CardHeader title="AI requests by workflow (this month)" /><CardBody>{byWorkflow.length ? <SimpleBars data={byWorkflow} /> : <p className="text-[13px] text-ink-3">No AI usage this month.</p>}</CardBody></Card>
    </div>
  );
}

async function Users({ db, q, me }: { db: DB; q: string; me: string }) {
  let query = db.from("profiles").select("id, full_name, email, account_type, is_platform_admin, is_suspended, created_at").order("created_at", { ascending: false }).limit(200);
  if (q) query = query.or(`email.ilike.%${q.replace(/[%,()]/g, "")}%,full_name.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data } = await query;
  return (
    <Card><CardHeader title="Users" action={<form className="flex gap-2"><input type="hidden" name="tab" value="users" /><Input name="q" defaultValue={q} placeholder="Search email or name" className="h-9 w-64" aria-label="Search users" /><button className={buttonVariants({ size: "sm", variant: "secondary" })}>Search</button></form>} />
      <CardBody className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]">
        <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">User</th><th className="pb-2 font-medium">Type</th><th className="pb-2 font-medium">Joined</th><th className="pb-2 font-medium">Status</th><th className="pb-2 font-medium">Actions</th></tr></thead>
        <tbody className="divide-y divide-line">{(data ?? []).map((u) => (
          <tr key={u.id}><td className="py-2"><span className="font-medium">{u.full_name || "—"}</span><span className="block text-[12px] text-ink-3">{u.email}</span></td><td>{u.account_type}</td><td>{fmtDate(u.created_at)}</td>
            <td className="space-x-1">{u.is_platform_admin ? <Badge tone="purple">admin</Badge> : null}{u.is_suspended ? <Badge tone="red">suspended</Badge> : <Badge tone="green">active</Badge>}</td>
            <td>{u.id !== me ? <UserFlags id={u.id} suspended={u.is_suspended} admin={u.is_platform_admin} /> : <span className="text-[12px] text-ink-3">You</span>}</td></tr>))}</tbody></table></CardBody></Card>
  );
}

async function Orgs({ db }: { db: DB }) {
  const [{ data: orgs }, { data: subs }, { data: plans }, { data: members }] = await Promise.all([
    db.from("organizations").select("id, name, created_at").order("created_at", { ascending: false }).limit(300),
    db.from("subscriptions").select("id, organization_id, plan_id, status").not("organization_id", "is", null),
    db.from("plans").select("id, name").order("sort_order"), db.from("organization_members").select("organization_id"),
  ]);
  return (
    <Card><CardHeader title="Organizations" /><CardBody className="overflow-x-auto"><table className="w-full min-w-[640px] text-[13px]">
      <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">Organization</th><th className="pb-2 font-medium">Members</th><th className="pb-2 font-medium">Created</th><th className="pb-2 font-medium">Plan</th></tr></thead>
      <tbody className="divide-y divide-line">{(orgs ?? []).map((o) => { const sub = (subs ?? []).find((x) => x.organization_id === o.id); return (
        <tr key={o.id}><td className="py-2 font-medium">{o.name}</td><td>{(members ?? []).filter((m) => m.organization_id === o.id).length}</td><td>{fmtDate(o.created_at)}</td>
          <td>{sub ? <SubscriptionPlan id={sub.id} plan={sub.plan_id} plans={plans ?? []} /> : <span className="text-ink-3">—</span>}</td></tr>); })}</tbody></table></CardBody></Card>
  );
}

async function Plans({ db }: { db: DB }) {
  const { data } = await db.from("plans").select("*").order("sort_order");
  return <div className="grid gap-4 lg:grid-cols-2">{(data ?? []).map((p) => <PlanEditor key={p.id} plan={p} />)}</div>;
}

async function Settings({ db }: { db: DB }) {
  const { data } = await db.from("platform_settings").select("key, value, updated_at").order("key");
  return <div className="grid gap-4 lg:grid-cols-2">{(data ?? []).map((r) => <SettingEditor key={r.key} k={r.key} value={r.value} updated={r.updated_at} />)}</div>;
}

async function Support({ db }: { db: DB }) {
  const { data } = await db.from("support_requests").select("*").order("created_at", { ascending: false }).limit(200);
  return (
    <Card><CardHeader title="Support requests" /><CardBody className="divide-y divide-line">{(data ?? []).length ? (data ?? []).map((r) => (
      <div key={r.id} className="py-3 text-[13px]"><div className="flex flex-wrap items-center gap-2"><b className="font-medium">{r.subject}</b><span className="text-ink-3">{r.name} &lt;{r.email}&gt; · {fmtDate(r.created_at)}</span><span className="flex-1" /><SupportStatus id={r.id} status={r.status} /></div>
        <p className="mt-1 whitespace-pre-wrap text-ink-2">{r.message}</p></div>)) : <p className="text-[13px] text-ink-3">No support requests.</p>}</CardBody></Card>
  );
}

async function Errors({ db }: { db: DB }) {
  const { data } = await db.from("error_events").select("*").order("created_at", { ascending: false }).limit(200);
  return (
    <Card><CardHeader title="Recent errors" description="Server-side errors logged by the application (no secrets or document contents)." /><CardBody className="divide-y divide-line">{(data ?? []).length ? (data ?? []).map((e) => (
      <div key={e.id} className="py-2 text-[12.5px]"><span className="text-ink-3">{new Date(e.created_at).toLocaleString("en-GB")}</span> <Badge tone="red">{e.source}</Badge> <span className="font-mono">{e.message}</span></div>)) : <p className="text-[13px] text-ink-3">No errors logged.</p>}</CardBody></Card>
  );
}
