import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/primitives";
import { ProjectWizard } from "./wizard";
export const metadata = { title: "Create project" };
export default async function Page({ searchParams }: PageProps<"/app/projects/new">) {
  const s = await requireUser();
  const sp = await searchParams;
  const orgIds = s.memberships.map((m) => m.organization_id);
  const [{ data: templates }, { data: departments }] = await Promise.all([
    s.supabase.from("templates").select("id, name, category, description, content, is_system").order("is_system", { ascending: false }).order("name"),
    orgIds.length ? s.supabase.from("departments").select("id, name, organization_id").in("organization_id", orgIds).order("name") : Promise.resolve({ data: [] }),
  ]);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <PageHeader title="Create a project" description="Describe the problem in your own words. You can refine everything later." breadcrumbs={[{ label: "Projects", href: "/app/projects" }, { label: "New" }]} />
      <ProjectWizard
        orgs={s.memberships.map((m) => ({ id: m.organization_id, name: m.organizations.name }))}
        departments={departments ?? []}
        templates={(templates ?? []) as never}
        initialTemplate={typeof sp.template === "string" ? sp.template : undefined}
        ownerName={s.profile.full_name || s.profile.email}
      />
    </div>
  );
}
