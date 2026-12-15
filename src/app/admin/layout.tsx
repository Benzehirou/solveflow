import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/auth/session";
import { Logo } from "@/components/marketing/chrome";

export const metadata = { title: "Platform admin", robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requirePlatformAdmin();
  return (
    <div className="min-h-dvh bg-subtle">
      <header className="border-b border-line bg-white"><div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-8">
        <Link href="/admin"><Logo /></Link><span className="rounded-full bg-secondary-50 px-2.5 py-0.5 text-[12px] font-medium text-secondary">Platform admin</span>
        <span className="flex-1" /><Link href="/app" className="text-[13px] text-ink-2 hover:text-ink">Back to app</Link></div></header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
