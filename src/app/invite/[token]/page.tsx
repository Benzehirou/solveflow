import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AcceptInvite } from "./accept";
import { Logo } from "@/components/marketing/chrome";
export default async function Page({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const s = await getSession();
  if (!s) redirect(`/login?next=/invite/${token}`);
  return (
    <div className="grid min-h-screen place-items-center bg-subtle p-6">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-[var(--shadow-pop)]">
        <div className="flex justify-center"><Logo /></div>
        <h1 className="mt-6 text-xl font-semibold">Join your team</h1>
        <p className="mt-2 text-sm text-ink-3">You&apos;re signed in as <b>{s.user.email}</b>. Invitations only work for the email address they were sent to.</p>
        <AcceptInvite token={token} />
        <Link href="/app" className="mt-4 block text-sm text-ink-3">Not now</Link>
      </div>
    </div>
  );
}
