// Development seed — NEVER run against production.
// Creates two demo users, a demo organization and one clearly-labelled demo project so you can click through
// every stage locally. All seeded content is prefixed "[DEMO]" and is not real business data.
//
// Usage:  SEED_ALLOW=1 node --env-file=.env.local scripts/seed-dev.ts
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (process.env.SEED_ALLOW !== "1") throw new Error("Refusing to seed: set SEED_ALLOW=1 (development only).");
if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed in production.");
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
if (!/localhost|127\.0\.0\.1/.test(url) && process.env.SEED_REMOTE !== "1") throw new Error("Refusing to seed a non-local database. Set SEED_REMOTE=1 only for a disposable staging project.");

const db = createClient(url, key, { auth: { persistSession: false } });
const pw = () => randomBytes(12).toString("base64url") + "9a";

async function user(email: string, full_name: string) {
  const password = pw();
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, account_type: "individual" } });
  if (error) throw new Error(`${email}: ${error.message}`);
  return { id: data.user.id, email, password };
}
const must = <T>(r: { data: T | null; error: { message: string } | null }) => { if (r.error || !r.data) throw new Error(r.error?.message ?? "no data"); return r.data; };

const admin = await user("demo.manager@example.test", "Demo Manager");
const analyst = await user("demo.analyst@example.test", "Demo Analyst");

const org = must(await db.from("organizations").insert({ name: "[DEMO] Northwind Logistics", created_by: admin.id }).select("id").single());
await db.from("subscriptions").insert({ organization_id: org.id, plan_id: "business", status: "active" });
const dept = must(await db.from("departments").insert({ organization_id: org.id, name: "Operations", manager_id: admin.id }).select("id").single());
await db.from("organization_members").update({ department_id: dept.id }).eq("organization_id", org.id).eq("user_id", admin.id);
await db.from("organization_members").insert({ organization_id: org.id, user_id: analyst.id, role: "member", department_id: dept.id });

const project = must(await db.from("projects").insert({
  name: "[DEMO] Reduce late deliveries", description: "Demo project for local development.", owner_id: admin.id, organization_id: org.id,
  department_id: dept.id, category: "Operations", priority: "high", status: "active", budget: 25000,
}).select("id").single());
await db.from("project_members").insert({ project_id: project.id, user_id: analyst.id, role: "member", added_by: admin.id });
await db.from("problem_definitions").update({
  title: "[DEMO] Late deliveries", description: "Demo: a share of outbound orders arrive after the promised date.",
  current_performance: "Demo baseline: 18% late", desired_performance: "Demo target: under 5% late", scope: "Outbound parcels from the main warehouse",
  problem_statement: "[DEMO] 18% of outbound orders were delivered late over the last quarter, against a 5% target.",
}).eq("project_id", project.id);
const kpi = must(await db.from("kpis").insert({ project_id: project.id, name: "Late delivery rate", unit: "%", direction: "decrease", baseline: 18, target: 5, created_by: admin.id }).select("id").single());
await db.from("kpi_measurements").insert({ project_id: project.id, kpi_id: kpi.id, measured_on: new Date().toISOString().slice(0, 10), value: 18, phase: "before", note: "[DEMO] value", recorded_by: admin.id });
await db.from("data_sources").insert({ project_id: project.id, title: "[DEMO] Dispatch log extract", kind: "manual", description: "Demo observation entered by the seed script.", reliability: "medium", uploaded_by: analyst.id });

console.log("Seeded demo data. Sign in locally with:");
for (const u of [admin, analyst]) console.log(`  ${u.email}  /  ${u.password}`);
console.log("These are throwaway local accounts. Delete them from Supabase Auth when done.");
