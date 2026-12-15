import Link from "next/link";
import { Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listProjects } from "@/lib/queries";
import { toRows } from "@/lib/project-rows";
import { ProjectList } from "@/components/app/project-list";
import { PageHeader } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
export const metadata = { title: "My Projects" };
export default async function Page() {
  const s = await requireUser();
  const projects = await listProjects(s.supabase);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
      <PageHeader title="My Projects" description="All projects you own, are a member of, or oversee." breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Projects" }]} actions={<Link href="/app/projects/new" className={buttonVariants()}><Plus />New project</Link>} />
      <ProjectList projects={toRows(projects)} />
    </div>
  );
}
