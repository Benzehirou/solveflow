import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { SettingsForms } from "./forms";

export const metadata = { title: "Settings" };

export default async function Page() {
  const s = await requireUser();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <PageHeader title="Settings" description="Your profile, notifications and account." breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Settings" }]}
        actions={<Link href="/app/settings/billing" className={buttonVariants({ variant: "secondary" })}>Subscription & usage</Link>} />
      <SettingsForms profile={{ full_name: s.profile.full_name ?? "", job_title: s.profile.job_title ?? "", email: s.profile.email, notification_prefs: s.profile.notification_prefs ?? {} }}
        provider={(s.user.app_metadata?.provider as string) ?? "email"} />
    </div>
  );
}
