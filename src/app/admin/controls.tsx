"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useAction, useToast } from "@/components/ui/client";
import { setUserFlags, updatePlan, updateSetting, updateSupportStatus, setSubscriptionPlan } from "@/server/actions/admin";
import { fmtDate } from "@/lib/utils";

export function UserFlags({ id, suspended, admin }: { id: string; suspended: boolean; admin: boolean }) {
  const { exec, pending } = useAction();
  return <span className="flex gap-1">
    <Button size="sm" variant={suspended ? "secondary" : "ghost"} loading={pending} onClick={() => confirm(suspended ? "Reactivate this user?" : "Suspend this user? They will be signed out of the app.") && exec(() => setUserFlags(id, { is_suspended: !suspended }), { success: "Updated" })}>{suspended ? "Reactivate" : "Suspend"}</Button>
    <Button size="sm" variant="ghost" loading={pending} onClick={() => confirm(admin ? "Remove platform admin rights?" : "Grant platform admin rights? This gives full access to the admin panel.") && exec(() => setUserFlags(id, { is_platform_admin: !admin }), { success: "Updated" })}>{admin ? "Remove admin" : "Make admin"}</Button>
  </span>;
}

export function SubscriptionPlan({ id, plan, plans }: { id: string; plan: string; plans: { id: string; name: string }[] }) {
  const { exec } = useAction();
  return <Select className="h-8 w-40" value={plan} onChange={(e) => exec(() => setSubscriptionPlan(id, e.target.value, null), { success: "Plan changed" })} aria-label="Plan">{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>;
}

export function SupportStatus({ id, status }: { id: string; status: string }) {
  const { exec } = useAction();
  return <Select className="h-8 w-36" value={status} onChange={(e) => exec(() => updateSupportStatus(id, e.target.value as "open"), { success: "Status updated" })} aria-label="Status">{["open", "in_progress", "closed"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}</Select>;
}

const LIMIT_LABELS = { active_projects: "Active projects", ai_requests_per_month: "AI requests / month", storage_mb: "Storage (MB)", members: "Members", file_upload_mb: "Max file (MB)" } as const;

export function PlanEditor({ plan }: { plan: { id: string; name: string; price_monthly_cents: number | null; stripe_price_id: string | null; limits: Record<string, number>; is_public: boolean } }) {
  const { exec, pending } = useAction();
  const [f, setF] = React.useState({ name: plan.name, price: plan.price_monthly_cents == null ? "" : String(plan.price_monthly_cents / 100), stripe: plan.stripe_price_id ?? "", is_public: plan.is_public, limits: { ...plan.limits } });
  return (
    <Card><CardHeader title={`${plan.name} (${plan.id})`} description="-1 means unlimited." /><CardBody>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); exec(() => updatePlan(plan.id, { name: f.name, price_monthly_cents: f.price === "" ? null : Math.round(Number(f.price) * 100), stripe_price_id: f.stripe, is_public: f.is_public,
        limits: Object.fromEntries(Object.keys(LIMIT_LABELS).map((k) => [k, Number(f.limits[k] ?? 0)])) }), { success: "Plan saved" }); }}>
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Price / month (USD, blank = custom)"><Input type="number" min={0} step="1" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        <Field label="Stripe price ID" className="sm:col-span-2"><Input value={f.stripe} onChange={(e) => setF({ ...f, stripe: e.target.value })} placeholder="price_…" /></Field>
        {Object.entries(LIMIT_LABELS).map(([k, l]) => <Field key={k} label={l}><Input type="number" min={-1} value={f.limits[k] ?? 0} onChange={(e) => setF({ ...f, limits: { ...f.limits, [k]: Number(e.target.value) } })} /></Field>)}
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.is_public} onChange={(e) => setF({ ...f, is_public: e.target.checked })} />Show on pricing page</label>
        <div className="sm:col-span-2"><Button type="submit" loading={pending}>Save plan</Button></div>
      </form>
    </CardBody></Card>
  );
}

const SETTING_HELP: Record<string, string> = {
  ai: "model and report_model: OpenAI model ids; enabled: turn AI off platform-wide; max_output_tokens.",
  registration: "open: allow new sign-ups; google_enabled: informational (Google sign-in is enabled via NEXT_PUBLIC_GOOGLE_AUTH_ENABLED and Supabase).",
  uploads: "max_file_mb: platform-wide upload cap (the storage bucket also enforces 25 MB).",
  branding: "product_name shown in the app.",
};

export function SettingEditor({ k, value, updated }: { k: string; value: unknown; updated: string }) {
  const { exec, pending } = useAction();
  const toast = useToast();
  const [text, setText] = React.useState(JSON.stringify(value, null, 2));
  return (
    <Card><CardHeader title={k} description={SETTING_HELP[k]} /><CardBody className="space-y-2">
      <Textarea rows={7} className="font-mono text-[12.5px]" value={text} onChange={(e) => setText(e.target.value)} aria-label={`${k} settings JSON`} />
      <div className="flex items-center gap-3"><Button size="sm" loading={pending} onClick={() => {
        let parsed: unknown; try { parsed = JSON.parse(text); } catch { return toast("error", "Invalid JSON"); }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return toast("error", "Settings must be a JSON object");
        exec(() => updateSetting(k, parsed as Record<string, unknown>), { success: "Setting saved" });
      }}>Save</Button><span className="text-[12px] text-ink-3">Updated {fmtDate(updated)}</span></div>
    </CardBody></Card>
  );
}
