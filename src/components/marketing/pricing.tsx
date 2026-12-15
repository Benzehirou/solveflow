import Link from "next/link";
import { Check } from "lucide-react";
import { getPublicPlans } from "@/lib/billing/catalog";
import { buttonVariants } from "@/components/ui/button";
import { formatLimit } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

export async function PricingTable() {
  const plans = await getPublicPlans();
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {plans.map((p) => {
        const featured = p.id === "professional";
        return (
          <div key={p.id} className={cn("flex flex-col rounded-2xl border bg-white p-6", featured ? "border-primary shadow-[var(--shadow-pop)]" : "border-line")}>
            <div className="flex items-center justify-between"><p className="font-semibold text-ink">{p.name}</p>{featured ? <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary">Popular</span> : null}</div>
            <p className="mt-1 min-h-10 text-[13px] text-ink-3">{p.description}</p>
            <p className="mt-4 text-3xl font-semibold tracking-tight text-ink">
              {p.price_monthly_cents === null ? "Custom" : p.price_monthly_cents === 0 ? "$0" : `$${(p.price_monthly_cents / 100).toFixed(0)}`}
              {p.price_monthly_cents ? <span className="text-sm font-normal text-ink-3"> / month</span> : null}
            </p>
            <ul className="mt-5 flex-1 space-y-2 text-[13.5px] text-ink-2">
              {(p.features as string[]).map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{f}</li>)}
              <li className="flex gap-2 text-ink-3"><Check className="mt-0.5 size-4 shrink-0 text-ink-3" />{formatLimit(p.limits.ai_requests_per_month)} AI requests / month</li>
            </ul>
            <Link href={p.price_monthly_cents === null ? "/contact" : "/register"} className={cn(buttonVariants({ variant: featured ? "primary" : "secondary" }), "mt-6")}>
              {p.price_monthly_cents === null ? "Contact sales" : p.price_monthly_cents === 0 ? "Start free" : `Choose ${p.name}`}
            </Link>
          </div>
        );
      })}
    </div>
  );
}
