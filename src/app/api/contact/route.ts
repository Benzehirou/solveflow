import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";

const body = z.object({ name: z.string().trim().min(1).max(200), email: z.string().email().max(300), subject: z.string().trim().min(2).max(300), message: z.string().trim().min(10).max(5000), website: z.string().max(0).optional() });

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Please complete all fields (message at least 10 characters)." }, { status: 400 });
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Contact form is not configured yet." }, { status: 503 });
  const admin = createAdminClient();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { data: ok } = await admin.rpc("check_rate_limit", { p_key: `contact:${ip}`, p_limit: 5, p_window_seconds: 3600 });
  if (ok === false) return NextResponse.json({ error: "Too many messages. Please try again later." }, { status: 429 });
  const s = await getSession().catch(() => null);
  const { website: _hp, ...rest } = parsed.data;
  void _hp;
  const { error } = await admin.from("support_requests").insert({ ...rest, user_id: s?.user.id ?? null });
  if (error) return NextResponse.json({ error: "Could not send message." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
