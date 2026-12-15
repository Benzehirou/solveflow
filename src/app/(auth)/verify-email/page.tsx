import { MailCheck } from "lucide-react";
import { ResendButton } from "./resend";
export const metadata = { title: "Verify your email" };
export default async function Page({ searchParams }: PageProps<"/verify-email">) {
  const { email } = await searchParams;
  return (
    <div className="text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary-50 text-primary"><MailCheck className="size-6" /></div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Check your inbox</h1>
      <p className="mt-2 text-sm text-ink-3">We sent a verification link to <b className="text-ink">{typeof email === "string" ? email : "your email"}</b>. Click it to activate your account.</p>
      {typeof email === "string" ? <ResendButton email={email} /> : null}
    </div>
  );
}
