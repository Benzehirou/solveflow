import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/primitives";
import { NotificationList } from "./list";

export const metadata = { title: "Notifications" };

export default async function Page() {
  const s = await requireUser();
  const { data } = await s.supabase.from("notifications").select("id, kind, title, body, link, read_at, created_at").eq("user_id", s.user.id).order("created_at", { ascending: false }).limit(200);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <PageHeader title="Notifications" description="Approvals, assignments, mentions and team changes." breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Notifications" }]} />
      <NotificationList items={data ?? []} />
    </div>
  );
}
