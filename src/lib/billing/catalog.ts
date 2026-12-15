import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env, isSupabaseConfigured } from "@/lib/env";
import { DEFAULT_PLANS, type PlanRow } from "./plans";

export async function getPublicPlans(): Promise<PlanRow[]> {
  if (!isSupabaseConfigured()) return DEFAULT_PLANS;
  try {
    const sb = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
    const { data } = await sb.from("plans").select("*").eq("is_public", true).order("sort_order");
    return data?.length ? (data as PlanRow[]) : DEFAULT_PLANS;
  } catch { return DEFAULT_PLANS; }
}
