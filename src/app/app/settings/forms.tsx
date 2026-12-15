"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Field, Input } from "@/components/ui/primitives";
import { useAction, useToast } from "@/components/ui/client";
import { updateProfile, updateNotificationPrefs } from "@/server/actions/account";
import { updatePassword } from "@/server/actions/auth";

const PREFS = [["in_app", "In-app notifications"], ["email", "Email notifications"], ["approvals", "Approval requests and decisions"], ["deadlines", "Deadline reminders"]] as const;

export function SettingsForms({ profile, provider }: { profile: { full_name: string; job_title: string; email: string; notification_prefs: Record<string, boolean> }; provider: string }) {
  const { exec, pending } = useAction();
  const toast = useToast();
  const router = useRouter();
  const [p, setP] = React.useState({ full_name: profile.full_name, job_title: profile.job_title });
  const [prefs, setPrefs] = React.useState({ email: true, in_app: true, deadlines: true, approvals: true, ...profile.notification_prefs });
  const [confirm, setConfirm] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);
  const [pwState, pwAction, pwPending] = React.useActionState(updatePassword, undefined);

  const del = async () => {
    setDeleting(true);
    const res = await fetch("/api/account/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm }) });
    const j = await res.json().catch(() => ({}));
    setDeleting(false);
    if (!res.ok) return toast("error", j.error ?? "Could not delete account");
    router.replace("/?deleted=1");
  };

  return (
    <div className="space-y-5">
      <Card id="profile"><CardHeader title="Profile" /><CardBody>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); exec(() => updateProfile(p), { success: "Profile saved" }); }}>
          <Field label="Full name" htmlFor="fn"><Input id="fn" required minLength={2} value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} /></Field>
          <Field label="Job title" htmlFor="jt"><Input id="jt" value={p.job_title} onChange={(e) => setP({ ...p, job_title: e.target.value })} /></Field>
          <Field label="Email" htmlFor="em" hint="Contact support to change your sign-in email."><Input id="em" value={profile.email} disabled /></Field>
          <div className="flex items-end"><Button type="submit" loading={pending}>Save profile</Button></div>
        </form>
      </CardBody></Card>
      <Card><CardHeader title="Notifications" /><CardBody className="space-y-2">
        {PREFS.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-[13.5px]"><input type="checkbox" checked={!!prefs[k]} onChange={(e) => setPrefs({ ...prefs, [k]: e.target.checked })} />{l}</label>)}
        <Button size="sm" variant="secondary" loading={pending} onClick={() => exec(() => updateNotificationPrefs({ email: !!prefs.email, in_app: !!prefs.in_app, deadlines: !!prefs.deadlines, approvals: !!prefs.approvals }), { success: "Preferences saved" })}>Save preferences</Button>
      </CardBody></Card>
      <Card id="account"><CardHeader title="Password" description={provider === "google" ? "You sign in with Google. Setting a password lets you sign in with email too." : undefined} /><CardBody>
        <form action={pwAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="New password" htmlFor="pw" hint="At least 10 characters with a letter and a number." className="flex-1"><Input id="pw" name="password" type="password" autoComplete="new-password" required minLength={10} /></Field>
          <Field label="Confirm" htmlFor="pw2" className="flex-1"><Input id="pw2" name="confirm" type="password" autoComplete="new-password" required minLength={10} /></Field>
          <Button type="submit" variant="secondary" loading={pwPending}>Update password</Button>
        </form>
        {pwState?.error ? <p role="alert" className="mt-2 text-[13px] text-danger">{pwState.error}</p> : null}
      </CardBody></Card>
      <Card><CardHeader title="Your data" description="Download everything you have created, as JSON." /><CardBody>
        <a href="/api/account/export" className={buttonVariants({ variant: "secondary" })}><Download />Export my data</a>
      </CardBody></Card>
      <Card className="border-danger/30"><CardHeader title="Delete account" description="Permanently deletes your account. Personal projects and files are deleted; projects inside an organization are transferred to its administrator. This cannot be undone." /><CardBody>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label='Type "DELETE" to confirm' htmlFor="dc" className="flex-1"><Input id="dc" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          <Button variant="danger" disabled={confirm !== "DELETE"} loading={deleting} onClick={del}><Trash2 />Delete my account</Button>
        </div>
      </CardBody></Card>
    </div>
  );
}
