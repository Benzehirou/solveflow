import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/primitives";
import { DecisionEditor } from "./editor";

export default async function Page({ params }: PageProps<"/app/decisions/[id]">) {
  const { id } = await params;
  const s = await requireUser();
  const { data: d } = await s.supabase.from("decisions").select("*").eq("id", id).maybeSingle();
  if (!d) notFound();
  if (d.project_id) redirect(`/app/projects/${d.project_id}?stage=5`);
  const { data: scores } = await s.supabase.from("solution_scores").select("option_id, criterion_key, score, rationale").eq("decision_id", id);
  const orgAdmin = d.organization_id ? s.memberships.some((m) => m.organization_id === d.organization_id && m.role === "org_admin") : false;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <PageHeader title={d.title} description="Standalone decision" breadcrumbs={[{ label: "Decision Center", href: "/app/decisions" }, { label: d.title }]} />
      <DecisionEditor decision={d} scores={scores ?? []} canEdit={d.owner_id === s.user.id || orgAdmin} />
    </div>
  );
}
