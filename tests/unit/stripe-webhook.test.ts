import { describe, it, expect, beforeAll } from "vitest";

beforeAll(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy_for_unit_tests";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_dummy_for_unit_tests";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy";
});

describe("Stripe webhook", () => {
  it("rejects requests without a signature", async () => {
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const res = await POST(new Request("http://x/api/stripe/webhook", { method: "POST", body: "{}" }));
    expect(res.status).toBe(400);
  });
  it("rejects forged signatures before touching the database", async () => {
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const res = await POST(new Request("http://x/api/stripe/webhook", { method: "POST", body: JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" }), headers: { "stripe-signature": "t=1,v1=deadbeef" } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid signature" });
  });
});
