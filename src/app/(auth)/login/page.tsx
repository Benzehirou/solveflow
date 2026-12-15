import Link from "next/link";
import { LoginForm } from "@/components/auth-forms";
import { env, isSupabaseConfigured } from "@/lib/env";
import { redirect } from "next/navigation";
export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: PageProps<"/login">) {
  if (!isSupabaseConfigured()) redirect("/setup");
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/app";
  const error = sp.error === "auth" ? "Sign-in failed. Please try again." : sp.error === "link" ? "That link is invalid or has expired." : undefined;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mb-6 mt-1 text-sm text-ink-3">Log in to continue solving.</p>
      <LoginForm next={next} google={env.googleAuthEnabled} error={error} />
      <p className="mt-6 text-center text-sm text-ink-3">New here? <Link href="/register" className="font-medium text-primary">Create an account</Link></p>
    </>
  );
}
