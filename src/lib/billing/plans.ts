export type PlanLimits = { active_projects: number; ai_requests_per_month: number; storage_mb: number; members: number; file_upload_mb: number };
export const UNLIMITED = -1;

export const FREE_LIMITS: PlanLimits = { active_projects: 1, ai_requests_per_month: 40, storage_mb: 50, members: 1, file_upload_mb: 5 };

export function withinLimit(used: number, limit: number | undefined | null, adding = 1): boolean {
  if (limit === undefined || limit === null || limit === UNLIMITED) return true;
  return used + adding <= limit;
}

export function formatLimit(n: number) { return n === UNLIMITED ? "Unlimited" : n.toLocaleString(); }

export function monthStart(d = new Date()): string {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

export type PlanRow = { id: string; name: string; description: string; price_monthly_cents: number | null; limits: PlanLimits; features: string[]; is_public?: boolean; sort_order?: number; stripe_price_id?: string | null };

/** Mirrors supabase/migrations/*_storage_plans.sql; used only when the database is not reachable (e.g. static marketing build). */
export const DEFAULT_PLANS: PlanRow[] = [
  { id: "free", name: "Free", description: "For individuals exploring structured problem solving.", price_monthly_cents: 0, limits: FREE_LIMITS, features: ["One active project", "Limited AI assistance", "Basic analysis tools", "Basic reports"] },
  { id: "professional", name: "Professional", description: "For managers, consultants and analysts.", price_monthly_cents: 2900, limits: { active_projects: 15, ai_requests_per_month: 600, storage_mb: 2048, members: 1, file_upload_mb: 25 }, features: ["Multiple projects", "Advanced AI analysis", "Document uploads & extraction", "Advanced analytical tools", "Detailed PDF & Word reports"] },
  { id: "business", name: "Business", description: "For teams solving problems together.", price_monthly_cents: 9900, limits: { active_projects: 100, ai_requests_per_month: 3000, storage_mb: 20480, members: 25, file_upload_mb: 25 }, features: ["Everything in Professional", "Team members & shared workspaces", "Stage approvals", "Executive dashboards", "Advanced reporting"] },
  { id: "enterprise", name: "Enterprise", description: "Custom limits, permissions and support.", price_monthly_cents: null, limits: { active_projects: -1, ai_requests_per_month: -1, storage_mb: -1, members: -1, file_upload_mb: 25 }, features: ["Custom user limits", "Advanced permissions", "Custom workflows", "Enterprise reporting", "Integrations", "Custom support"] },
];
