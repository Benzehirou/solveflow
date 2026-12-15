import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getStripe } from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

const body = z.object({ planId: z.enum(["professional", "business"]), organizationId: z.string().uuid().nullable().optional() });

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "Payments are not configured yet. Set STRIPE_SECRET_KEY and plan price IDs." }, { status: 503 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { planId, organizationId } = parsed.data;
  if (organizationId && !s.memberships.some((m) => m.organization_id === organizationId && m.role === "org_admin")) {
    return NextResponse.json({ error: "Only organization administrators can manage billing." }, { status: 403 });
  }
  const admin = createAdminClient();
  const { data: plan } = await admin.from("plans").select("stripe_price_id").eq("id", planId).single();
  if (!plan?.stripe_price_id) return NextResponse.json({ error: "This plan has no Stripe price configured. Set it in Admin → Plans." }, { status: 503 });

  const subQuery = organizationId ? admin.from("subscriptions").select("stripe_customer_id").eq("organization_id", organizationId) : admin.from("subscriptions").select("stripe_customer_id").eq("user_id", s.user.id);
  const { data: sub } = await subQuery.maybeSingle();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: plan.stripe_price_id, quantity: 1 }],
    customer: sub?.stripe_customer_id ?? undefined,
    customer_email: sub?.stripe_customer_id ? undefined : s.user.email,
    success_url: `${env.appUrl}/app/settings/billing?checkout=success`,
    cancel_url: `${env.appUrl}/app/settings/billing?checkout=cancelled`,
    client_reference_id: s.user.id,
    metadata: { user_id: s.user.id, organization_id: organizationId ?? "", plan_id: planId },
    subscription_data: { metadata: { user_id: s.user.id, organization_id: organizationId ?? "", plan_id: planId } },
  });
  return NextResponse.json({ url: session.url });
}
