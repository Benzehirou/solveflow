import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, mapStripeStatus } from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import { logError } from "@/lib/billing/usage";


/** Stripe webhook: signature-verified, idempotent (processed_webhook_events), service-role writes only. */
export async function POST(req: Request) {
  const stripe = getStripe();
  const { stripeWebhookSecret } = serverEnv();
  if (!stripe || !stripeWebhookSecret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const sig = req.headers.get("stripe-signature");
  if (!sig) return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig, stripeWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  const admin = createAdminClient();
  const seen = await admin.from("processed_webhook_events").insert({ id: event.id, type: event.type });
  if (seen.error?.code === "23505") return NextResponse.json({ received: true, duplicate: true });

  try {
    if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const sub = event.data.object as Stripe.Subscription;
      const md = sub.metadata ?? {};
      const planId = md.plan_id || "professional";
      const row = {
        plan_id: event.type === "customer.subscription.deleted" ? "free" : planId,
        status: event.type === "customer.subscription.deleted" ? "active" as const : mapStripeStatus(sub.status),
        stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
        stripe_subscription_id: event.type === "customer.subscription.deleted" ? null : sub.id,
        current_period_end: sub.items.data[0]?.current_period_end ? new Date(sub.items.data[0].current_period_end * 1000).toISOString() : null,
        cancel_at_period_end: sub.cancel_at_period_end,
      };
      const q = md.organization_id ? admin.from("subscriptions").update(row).eq("organization_id", md.organization_id) : admin.from("subscriptions").update(row).eq("user_id", md.user_id);
      const res = await q.select("id");
      if (!res.data?.length) {
        await admin.from("subscriptions").insert({ ...row, organization_id: md.organization_id || null, user_id: md.organization_id ? null : md.user_id });
      }
    }
  } catch (e) {
    await admin.from("processed_webhook_events").delete().eq("id", event.id); // allow Stripe to retry
    await logError("stripe.webhook", e, { type: event.type });
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
