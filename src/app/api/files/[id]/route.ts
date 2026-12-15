import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";

/** Returns a short-lived signed URL for an evidence file. RLS on data_sources + storage policies decide access. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { data: ev } = await s.supabase.from("data_sources").select("file_path, file_name").eq("id", id).maybeSingle();
  if (!ev?.file_path) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { data, error } = await s.supabase.storage.from("evidence").createSignedUrl(ev.file_path, 60, { download: ev.file_name ?? true });
  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
