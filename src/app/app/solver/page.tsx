import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
/** "AI Problem Solver" resumes the most recently updated active project, or starts a new one. */
export default async function Page() {
  const s = await requireUser();
  const { data } = await s.supabase.from("projects").select("id, current_stage").in("status", ["active", "pending_approval"]).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  redirect(data ? `/app/projects/${data.id}?stage=${data.current_stage}&panel=ai` : "/app/projects/new");
}
