"use client";
import * as React from "react";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/primitives";
import { signIn, signUp, requestPasswordReset, updatePassword, signInWithGoogle, type FormState } from "@/server/actions/auth";

function Err({ state }: { state: FormState }) {
  if (state?.error) return <p className="rounded-xl bg-danger-50 px-3 py-2 text-sm text-danger" role="alert">{state.error}</p>;
  if (state?.message) return <p className="rounded-xl bg-success-50 px-3 py-2 text-sm text-success" role="status">{state.message}</p>;
  return null;
}

function GoogleButton({ next }: { next: string }) {
  const [pending, start] = React.useTransition();
  return (
    <Button type="button" variant="secondary" className="w-full" loading={pending} onClick={() => start(async () => { await signInWithGoogle(next); })}>
      <svg viewBox="0 0 24 24" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9Z"/></svg>
      Continue with Google
    </Button>
  );
}

export function LoginForm({ next, google, error }: { next: string; google: boolean; error?: string }) {
  const [state, action, pending] = useActionState(signIn, error ? { error } : undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Err state={state} />
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} /></Field>
      <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
      <div className="flex justify-end"><Link href="/forgot-password" className="text-[13px] text-primary hover:underline">Forgot password?</Link></div>
      <Button type="submit" className="w-full" loading={pending}>Log in</Button>
      {google ? <><Divider /><GoogleButton next={next} /></> : null}
    </form>
  );
}

const Divider = () => <div className="flex items-center gap-3 text-xs text-ink-3"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>;

export function RegisterForm({ google }: { google: boolean }) {
  const [state, action, pending] = useActionState(signUp, undefined);
  const [type, setType] = React.useState(state?.fields?.account_type ?? "individual");
  return (
    <form action={action} className="space-y-4">
      <Err state={state} />
      <Field label="Full name" htmlFor="full_name"><Input id="full_name" name="full_name" autoComplete="name" required defaultValue={state?.fields?.full_name} /></Field>
      <Field label="Work email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} /></Field>
      <Field label="Password" htmlFor="password" hint="At least 10 characters, with a letter and a number."><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} /></Field>
      <Field label="Account type" htmlFor="account_type">
        <Select id="account_type" name="account_type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="individual">Individual — just me</option>
          <option value="organization">Organization — my team or company</option>
        </Select>
      </Field>
      {type === "organization" ? <Field label="Organization name" htmlFor="organization_name"><Input id="organization_name" name="organization_name" required defaultValue={state?.fields?.organization_name} /></Field> : null}
      <Field label="Job title (optional)" htmlFor="job_title"><Input id="job_title" name="job_title" defaultValue={state?.fields?.job_title} /></Field>
      <label className="flex items-start gap-2 text-[13px] text-ink-3"><input type="checkbox" name="terms" required className="mt-0.5" /> <span>I agree to the <Link href="/terms" className="text-primary underline">Terms</Link> and <Link href="/privacy" className="text-primary underline">Privacy Policy</Link>.</span></label>
      <Button type="submit" className="w-full" loading={pending}>Create account</Button>
      {google ? <><Divider /><GoogleButton next="/app" /></> : null}
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="space-y-4">
      <Err state={state} />
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" required autoComplete="email" /></Field>
      <Button type="submit" className="w-full" loading={pending}>Send reset link</Button>
    </form>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <Err state={state} />
      <Field label="New password" htmlFor="password" hint="At least 10 characters, with a letter and a number."><Input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" /></Field>
      <Field label="Confirm password" htmlFor="confirm"><Input id="confirm" name="confirm" type="password" required autoComplete="new-password" /></Field>
      <Button type="submit" className="w-full" loading={pending}>Update password</Button>
    </form>
  );
}
