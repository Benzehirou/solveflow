import Link from "next/link";
import { Logo } from "@/components/marketing/chrome";
import { MethodologyWheel } from "@/components/methodology-wheel";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" aria-label="Home"><Logo /></Link>
        <div className="flex flex-1 items-center justify-center py-10"><div className="w-full max-w-sm">{children}</div></div>
      </div>
      <div className="hidden flex-col items-center justify-center bg-gradient-to-br from-primary-50 via-white to-secondary-50 p-12 lg:flex">
        <MethodologyWheel size={340} />
        <p className="mt-8 max-w-sm text-center text-lg font-medium text-ink">Turn business problems into evidence-based decisions and measurable results.</p>
      </div>
    </div>
  );
}
