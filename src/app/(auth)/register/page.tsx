import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth-forms";
import { env, isSupabaseConfigured } from "@/lib/env";
export const metadata = { title: "Create account" };
export default function Page() {
  if (!isSupabaseConfigured()) redirect("/setup");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Start solving</h1>
      <p className="mb-6 mt-1 text-sm text-ink-3">Create your free account. No credit card needed.</p>
      <RegisterForm google={env.googleAuthEnabled} />
      <p className="mt-6 text-center text-sm text-ink-3">Already have an account? <Link href="/login" className="font-medium text-primary">Log in</Link></p>
    </>
  );
}
