import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logError } from "@/lib/billing/usage";

/**
 * Permanently deletes the account. Projects owned by the user inside an organization are transferred
 * to an organization administrator; personal projects and their files are deleted.
 */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const parsed = z.object({ confirm: z.literal("DELETE") }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
  const admin = createAdminClient();
  try {
    const soleAdmin = [];
    for (const m of s.memberships.filter((x) => x.role === "org_admin")) {
      const { count } = await admin.from("organization_members").select("*", { count: "exact", head: true }).eq("organization_id", m.organization_id).eq("role", "org_admin");
      if ((count ?? 0) <= 1) soleAdmin.push(m.organizations.name);
    }
    if (soleAdmin.length) return NextResponse.json({ error: `Assign another administrator for: ${soleAdmin.join(", ")} before deleting your account.` }, { status: 409 });

    const { data: owned } = await admin.from("projects").select("id, organization_id").eq("owner_id", s.user.id);
    for (const p of owned ?? []) {
      if (p.organization_id) {
        const { data: orgAdmin } = await admin.from("organization_members").select("user_id").eq("organization_id", p.organization_id).eq("role", "org_admin").neq("user_id", s.user.id).limit(1).single();
        if (orgAdmin) { await admin.from("projects").update({ owner_id: orgAdmin.user_id }).eq("id", p.id); continue; }
      }
      const { data: files } = await admin.from("data_sources").select("file_path").eq("project_id", p.id).not("file_path", "is", null);
      if (files?.length) await admin.storage.from("evidence").remove(files.map((f) => f.file_path as string));
      await admin.from("projects").delete().eq("id", p.id);
    }
    await admin.from("decisions").delete().eq("owner_id", s.user.id).is("project_id", null);
    await admin.from("audit_logs").insert({ actor_id: s.user.id, action: "account.deleted", table_name: "auth.users", record_id: s.user.id });
    const re = await admin.rpc("reassign_user_content", { p_user: s.user.id });
    if (re.error) throw re.error;
    const del = await admin.auth.admin.deleteUser(s.user.id);
    if (del.error) throw del.error;
    await s.supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch (e) {
    await logError("account.delete", e, { user: s.user.id });
    return NextResponse.json({ error: "We could not delete your account automatically because you contributed to shared projects. Please contact support and we will complete the request." }, { status: 500 });
  }
}
