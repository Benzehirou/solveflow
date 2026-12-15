"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/primitives";

export function ContactForm() {
  const [state, setState] = React.useState<{ sending: boolean; done?: boolean; error?: string }>({ sending: false });
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState({ sending: true });
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    setState(res.ok ? { sending: false, done: true } : { sending: false, error: j.error ?? "Could not send" });
  }
  if (state.done) return <div className="rounded-2xl border border-line bg-success-50 p-6 text-center text-success">Thank you — we&apos;ll get back to you shortly.</div>;
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-white p-6 shadow-[var(--shadow-card)]">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="c-name"><Input id="c-name" name="name" required maxLength={200} autoComplete="name" /></Field>
        <Field label="Email" htmlFor="c-email"><Input id="c-email" name="email" type="email" required autoComplete="email" /></Field>
      </div>
      <Field label="Subject" htmlFor="c-subj"><Input id="c-subj" name="subject" required maxLength={300} /></Field>
      <Field label="Message" htmlFor="c-msg"><Textarea id="c-msg" name="message" required minLength={10} maxLength={5000} rows={6} /></Field>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error ? <p className="text-sm text-danger" role="alert">{state.error}</p> : null}
      <Button type="submit" loading={state.sending} className="w-full">Send message</Button>
    </form>
  );
}
