import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getStripe } from "@/lib/billing/stripe";
import { env } from "@/lib/env";

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "Payments are not configured." }, { status: 503 });
  const { organizationId } = (await req.json().catch(() => ({}))) as { organizationId?: string };
  if (organizationId && !s.memberships.some((m) => m.organization_id === organizationId && m.role === "org_admin")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const q = organizationId ? s.supabase.from("subscriptions").select("stripe_customer_id").eq("organization_id", organizationId) : s.supabase.from("subscriptions").select("stripe_customer_id").eq("user_id", s.user.id);
  const { data } = await q.maybeSingle();
  if (!data?.stripe_customer_id) return NextResponse.json({ error: "No billing account yet. Choose a paid plan first." }, { status: 400 });
  const portal = await stripe.billingPortal.sessions.create({ customer: data.stripe_customer_id, return_url: `${env.appUrl}/app/settings/billing` });
  return NextResponse.json({ url: portal.url });
}
