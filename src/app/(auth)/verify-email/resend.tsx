"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { resendVerification } from "@/server/actions/auth";
export function ResendButton({ email }: { email: string }) {
  const [sent, setSent] = React.useState(false);
  const [pending, start] = React.useTransition();
  return <Button variant="secondary" className="mt-6" loading={pending} disabled={sent} onClick={() => start(async () => { await resendVerification(email); setSent(true); })}>{sent ? "Email sent" : "Resend email"}</Button>;
}
