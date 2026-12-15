import "server-only";
import { Resend } from "resend";
import { serverEnv } from "@/lib/env";

/** Sends transactional email via Resend when configured. Returns false (and logs) when email is not configured. */
export async function sendEmail(msg: { to: string; subject: string; html: string }): Promise<boolean> {
  const { resendKey, emailFrom } = serverEnv();
  if (!resendKey) {
    console.warn("[email] RESEND_API_KEY not set — email not sent:", msg.subject);
    return false;
  }
  const { error } = await new Resend(resendKey).emails.send({ from: emailFrom, to: msg.to, subject: msg.subject, html: msg.html });
  if (error) { console.error("[email]", error); return false; }
  return true;
}
