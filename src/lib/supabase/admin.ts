import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env, serverEnv } from "@/lib/env";

/**
 * Service-role client. BYPASSES RLS — only use after an explicit authorization check,
 * for system tasks (usage metering, webhooks, admin console, share links, account deletion).
 */
export function createAdminClient() {
  const { serviceRoleKey } = serverEnv();
  if (!serviceRoleKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  return createClient(env.supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
