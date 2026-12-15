import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { AppShell } from "@/components/app/shell";
import { isSupabaseConfigured } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const s = await requireUser();
  const [{ count }, { data: subs }] = await Promise.all([
    s.supabase.from("notifications").select("*", { count: "exact", head: true }).eq("user_id", s.user.id).is("read_at", null),
    s.supabase.from("subscriptions").select("plan_id, plans(name), organization_id"),
  ]);
  const plan = (subs ?? []).map((x) => (x as unknown as { plans: { name: string } }).plans?.name).filter(Boolean)[0] ?? "Free";
  return (
    <AppShell user={{ name: s.profile.full_name || s.profile.email, email: s.profile.email, plan }} unread={count ?? 0} isAdmin={s.profile.is_platform_admin}>
      {children}
    </AppShell>
  );
}
