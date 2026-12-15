import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/primitives";
import { TemplateGallery } from "./gallery";

export const metadata = { title: "Templates" };

export default async function Page() {
  const s = await requireUser();
  const { data } = await s.supabase.from("templates").select("id, name, category, description, content, is_system, owner_id, organization_id").order("is_system", { ascending: false }).order("name");
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
      <PageHeader title="Templates" description="Start a project with guiding questions, suggested KPIs, data to collect and analysis tools for a common problem type." breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Templates" }]} />
      <TemplateGallery templates={(data ?? []) as never} userId={s.user.id} orgs={s.memberships.map((m) => ({ id: m.organization_id, name: m.organizations.name, admin: m.role === "org_admin" }))} />
    </div>
  );
}
