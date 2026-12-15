"use client";
import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardBody, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/client";
import type { PlanRow } from "@/lib/billing/plans";
import { formatLimit } from "@/lib/billing/plans";

export function BillingActions({ plans, stripeConfigured, targets, hasCustomer }: { plans: PlanRow[]; stripeConfigured: boolean; targets: { id: string | null; label: string }[]; hasCustomer: boolean }) {
  const toast = useToast();
  const [target, setTarget] = React.useState<string>("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const post = async (url: string, body: Record<string, unknown>, key: string) => {
    setBusy(key);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok || !j.url) return toast("error", j.error ?? "Something went wrong");
    window.location.href = j.url;
  };
  return (
    <section className="mt-8 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-lg font-semibold">Plans</h2>
        {targets.length > 1 ? <label className="flex items-center gap-2 text-[13px]">Billing for<Select className="h-9 w-56" value={target} onChange={(e) => setTarget(e.target.value)}>{targets.map((t) => <option key={t.id ?? ""} value={t.id ?? ""}>{t.label}</option>)}</Select></label> : null}
        {hasCustomer ? <Button variant="secondary" loading={busy === "portal"} onClick={() => post("/api/stripe/portal", { organizationId: target || undefined }, "portal")}>Manage billing</Button> : null}
      </div>
      {!stripeConfigured ? <p className="rounded-xl bg-warning-50 p-3 text-[13px] text-warning">Online payments are not configured on this deployment (STRIPE_SECRET_KEY). Contact the administrator to change plans.</p> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{plans.map((p) => (
        <Card key={p.id}><CardBody className="flex h-full flex-col gap-3">
          <p className="font-semibold">{p.name}</p>
          <p className="text-2xl font-semibold">{p.price_monthly_cents == null ? "Custom" : p.price_monthly_cents === 0 ? "Free" : `$${(p.price_monthly_cents / 100).toFixed(0)}`}<span className="text-[13px] font-normal text-ink-3">{p.price_monthly_cents ? " / month" : ""}</span></p>
          <ul className="flex-1 space-y-1 text-[12.5px] text-ink-2">
            <li>{formatLimit(p.limits.active_projects)} active projects</li><li>{formatLimit(p.limits.ai_requests_per_month)} AI requests / month</li>
            <li>{p.limits.storage_mb < 0 ? "Unlimited" : p.limits.storage_mb >= 1024 ? `${p.limits.storage_mb / 1024} GB` : `${p.limits.storage_mb} MB`} storage</li>
            {p.features.slice(0, 4).map((f) => <li key={f} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-success" />{f}</li>)}
          </ul>
          {p.id === "professional" || p.id === "business" ? <Button disabled={!stripeConfigured} loading={busy === p.id} onClick={() => post("/api/stripe/checkout", { planId: p.id, organizationId: target || null }, p.id)}>Choose {p.name}</Button>
            : p.id === "enterprise" ? <Link href="/contact" className={buttonVariants({ variant: "secondary" })}>Contact sales</Link> : null}
        </CardBody></Card>))}</div>
    </section>
  );
}
