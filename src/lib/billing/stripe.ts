import "server-only";
import Stripe from "stripe";
import { serverEnv } from "@/lib/env";

let stripe: Stripe | null = null;
export function getStripe(): Stripe | null {
  const { stripeSecret } = serverEnv();
  if (!stripeSecret) return null;
  stripe ??= new Stripe(stripeSecret);
  return stripe;
}

export function mapStripeStatus(s: Stripe.Subscription.Status): "trialing" | "active" | "past_due" | "canceled" | "incomplete" {
  switch (s) {
    case "trialing": return "trialing";
    case "active": return "active";
    case "past_due": case "unpaid": return "past_due";
    case "canceled": case "incomplete_expired": return "canceled";
    default: return "incomplete";
  }
}
