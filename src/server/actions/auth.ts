"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

export type FormState = { error?: string; message?: string; fields?: Record<string, string> } | undefined;

const password = z.string().min(10, "Use at least 10 characters").regex(/[A-Za-z]/, "Include a letter").regex(/[0-9]/, "Include a number");

async function limited(key: string, limit: number) {
  try {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const { data } = await createAdminClient().rpc("check_rate_limit", { p_key: `${key}:${ip}`, p_limit: limit, p_window_seconds: 900 });
    return data === false;
  } catch { return false; }
}

const safeNext = (n: FormDataEntryValue | null) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : "/app");

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (await limited("login", 10)) return { error: "Too many attempts. Please wait 15 minutes.", fields: { email } };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) {
    if (error.code === "email_not_confirmed") return { error: "Please verify your email first — check your inbox for the confirmation link.", fields: { email } };
    return { error: "Incorrect email or password.", fields: { email } };
  }
  redirect(safeNext(form.get("next")));
}

const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(200),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password,
  account_type: z.enum(["individual", "organization"]),
  organization_name: z.string().trim().max(200).optional(),
  job_title: z.string().trim().max(200).optional(),
  terms: z.literal("on", { message: "Please accept the terms" }),
}).refine((v) => v.account_type === "individual" || (v.organization_name && v.organization_name.length >= 2), { message: "Enter your organization's name", path: ["organization_name"] });

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const raw = Object.fromEntries(form) as Record<string, string>;
  const fields = { full_name: raw.full_name ?? "", email: raw.email ?? "", organization_name: raw.organization_name ?? "", job_title: raw.job_title ?? "", account_type: raw.account_type ?? "individual" };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  if (await limited("signup", 5)) return { error: "Too many sign-up attempts. Please try later.", fields };
  try {
    const { data: reg } = await createAdminClient().from("platform_settings").select("value").eq("key", "registration").maybeSingle();
    if (reg?.value?.open === false) return { error: "Registration is currently closed.", fields };
  } catch { /* settings unavailable: default open */ }
  const supabase = await createClient();
  const v = parsed.data;
  const { error } = await supabase.auth.signUp({
    email: v.email, password: v.password,
    options: {
      emailRedirectTo: `${env.appUrl}/auth/callback?next=/app`,
      data: { full_name: v.full_name, account_type: v.account_type, organization_name: v.account_type === "organization" ? v.organization_name : "", job_title: v.job_title ?? "" },
    },
  });
  if (error) return { error: error.code === "user_already_exists" ? "An account with this email already exists." : error.message, fields };
  redirect(`/verify-email?email=${encodeURIComponent(v.email)}`);
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email." };
  if (await limited("reset", 5)) return { error: "Too many requests. Please try later." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${env.appUrl}/auth/callback?next=/reset-password` });
  // Same response whether or not the account exists (prevents account enumeration).
  return { message: "If an account exists for that email, we've sent a reset link." };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const pw = password.safeParse(form.get("password"));
  if (!pw.success) return { error: pw.error.issues[0].message };
  if (form.get("password") !== form.get("confirm")) return { error: "Passwords do not match." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) return { error: error.message };
  redirect("/app?password=updated");
}

export async function resendVerification(email: string) {
  const supabase = await createClient();
  await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${env.appUrl}/auth/callback?next=/app` } });
  return { ok: true };
}

export async function signInWithGoogle(next: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${env.appUrl}/auth/callback?next=${encodeURIComponent(next.startsWith("/") ? next : "/app")}` } });
  if (error || !data.url) return { error: "Google sign-in is not available." };
  redirect(data.url);
}
