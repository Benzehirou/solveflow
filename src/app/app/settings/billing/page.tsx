import { requireUser } from "@/lib/auth/session";
import { PageHeader, Card, CardBody, CardHeader, Badge, Progress } from "@/components/ui/primitives";
import { getLimits, monthlyUsage } from "@/lib/billing/usage";
import { getPublicPlans } from "@/lib/billing/catalog";
import { formatLimit } from "@/lib/billing/plans";
import { getStripe } from "@/lib/billing/stripe";
import { fmtDate } from "@/lib/utils";
import { BillingActions } from "./actions";

export const metadata = { title: "Subscription" };

export default async function Page({ searchParams }: PageProps<"/app/settings/billing">) {
  const sp = await searchParams;
  const s = await requireUser();
  const adminOrgs = s.memberships.filter((m) => m.role === "org_admin");
  const orgIds = s.memberships.map((m) => m.organization_id);
  const [{ data: subs }, plans] = await Promise.all([
    s.supabase.from("subscriptions").select("id, user_id, organization_id, plan_id, status, current_period_end, cancel_at_period_end, stripe_customer_id, plans(name)")
      .or([`user_id.eq.${s.user.id}`, ...(orgIds.length ? [`organization_id.in.(${orgIds.join(",")})`] : [])].join(",")),
    getPublicPlans(),
  ]);
  let usage: { limits: Awaited<ReturnType<typeof getLimits>>; ai: number; storage: number; projects: number } | null = null;
  try {
    const [limits, ai, storage, { count }] = await Promise.all([getLimits(s.user.id), monthlyUsage(s.user.id, "ai_request"), monthlyUsage(s.user.id, "storage_bytes"),
      s.supabase.from("projects").select("*", { count: "exact", head: true }).eq("owner_id", s.user.id).in("status", ["draft", "active", "pending_approval"])]);
    usage = { limits, ai, storage: Math.round(storage / 1048576), projects: count ?? 0 };
  } catch { usage = null; }
  const rows = (subs ?? []) as unknown as { id: string; user_id: string | null; organization_id: string | null; plan_id: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean; stripe_customer_id: string | null; plans: { name: string } | null }[];
  const meter = (label: string, used: number, limit: number, unit = "") => (
    <div key={label}><div className="mb-1 flex justify-between text-[13px]"><span>{label}</span><span className="tabular-nums text-ink-2">{used.toLocaleString()}{unit} / {formatLimit(limit)}{limit >= 0 ? unit : ""}</span></div>
      <Progress value={limit < 0 ? 0 : limit === 0 ? 100 : (used / limit) * 100} tone={limit >= 0 && used >= limit ? "warning" : "primary"} /></div>);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <PageHeader title="Subscription & usage" breadcrumbs={[{ label: "Settings", href: "/app/settings" }, { label: "Subscription" }]} />
      {sp.checkout === "success" ? <p className="mb-4 rounded-xl bg-success-50 p-3 text-[13px] text-success">Thank you — your subscription will be active as soon as Stripe confirms the payment (usually a few seconds).</p> : null}
      {sp.checkout === "cancelled" ? <p className="mb-4 rounded-xl bg-subtle p-3 text-[13px] text-ink-2">Checkout was cancelled. No payment was taken.</p> : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader title="Current subscriptions" description="Your effective limits are the best of your personal plan and any organization plan you belong to." /><CardBody className="space-y-3">
          {rows.length ? rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3 text-[13px]">
              <span className="flex-1"><b className="font-medium">{r.plans?.name ?? r.plan_id}</b><span className="block text-[12px] text-ink-3">{r.organization_id ? s.memberships.find((m) => m.organization_id === r.organization_id)?.organizations.name : "Personal"}{r.current_period_end ? ` · ${r.cancel_at_period_end ? "ends" : "renews"} ${fmtDate(r.current_period_end)}` : ""}</span></span>
              <Badge tone={r.status === "active" || r.status === "trialing" ? "green" : "amber"}>{r.status}</Badge>
            </div>)) : <p className="text-[13px] text-ink-3">Free plan.</p>}
        </CardBody></Card>
        <Card><CardHeader title="Usage this month" /><CardBody className="space-y-4">
          {usage ? [meter("Active projects (owned)", usage.projects, usage.limits.active_projects), meter("AI requests", usage.ai, usage.limits.ai_requests_per_month), meter("Storage", usage.storage, usage.limits.storage_mb, " MB")]
            : <p className="text-[13px] text-ink-3">Usage is unavailable until the server is fully configured (SUPABASE_SERVICE_ROLE_KEY).</p>}
        </CardBody></Card>
      </div>
      <BillingActions plans={plans} stripeConfigured={!!getStripe()} targets={[{ id: null, label: "Personal" }, ...adminOrgs.map((m) => ({ id: m.organization_id, label: m.organizations.name }))]}
        hasCustomer={rows.some((r) => r.stripe_customer_id)} />
    </div>
  );
}
