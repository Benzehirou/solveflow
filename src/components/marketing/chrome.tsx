import Link from "next/link";
import { env } from "@/lib/env";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MobileNav } from "./mobile-nav";

export const NAV = [
  { href: "/how-it-works", label: "How it works" }, { href: "/features", label: "Features" }, { href: "/ai", label: "AI" },
  { href: "/industries", label: "Industries" }, { href: "/pricing", label: "Pricing" }, { href: "/about", label: "About" },
];

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold tracking-tight text-ink", className)}>
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#2563eb" /><stop offset="1" stopColor="#7c3aed" /></linearGradient></defs>
        <rect width="32" height="32" rx="9" fill="url(#lg)" />
        <path d="M9 19.5c2.2 2.6 5.4 3.6 8.4 2.6 3.6-1.2 5.4-5.1 3.9-8.5-1.2-2.7-4.2-4.1-7-3.3" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="11.2" cy="11.6" r="2.3" fill="#fff" />
      </svg>
      <span>{env.appName}</span>
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label={`${env.appName} home`}><Logo /></Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="rounded-full px-3 py-1.5 text-[13.5px] text-ink-2 hover:bg-muted hover:text-ink">{n.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Log in</Link>
          <Link href="/register" className={buttonVariants({ size: "sm" })}>Start solving</Link>
        </div>
        <MobileNav />
      </div>
    </header>
  );
}

export function SiteFooter() {
  const cols = [
    { title: "Product", links: [["How it works", "/how-it-works"], ["Features", "/features"], ["AI capabilities", "/ai"], ["Pricing", "/pricing"]] },
    { title: "Solutions", links: [["Industries", "/industries"], ["Decision Center", "/features#decisions"], ["Reports", "/features#reports"]] },
    { title: "Company", links: [["About", "/about"], ["Contact", "/contact"], ["Privacy Policy", "/privacy"], ["Terms", "/terms"]] },
  ];
  return (
    <footer className="border-t border-line bg-subtle">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-ink-3">Turn business problems into evidence-based decisions and measurable results.</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-[13px] font-semibold text-ink">{c.title}</p>
            <ul className="mt-3 space-y-2">{c.links.map(([l, h]) => <li key={h}><Link href={h} className="text-sm text-ink-3 hover:text-ink">{l}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line"><div className="mx-auto max-w-6xl px-5 py-5 text-xs text-ink-3">© {new Date().getFullYear()} {env.appName}. All rights reserved.</div></div>
    </footer>
  );
}

export function Section({ id, eyebrow, title, description, children, className }: { id?: string; eyebrow?: string; title: string; description?: string; children?: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cn("mx-auto max-w-6xl px-5 py-20 md:py-24", className)}>
      <div className="mx-auto max-w-2xl text-center">
        {eyebrow ? <p className="text-[13px] font-semibold uppercase tracking-wider text-primary">{eyebrow}</p> : null}
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink md:text-[40px] md:leading-[1.1]">{title}</h2>
        {description ? <p className="mt-4 text-[16px] leading-relaxed text-ink-3">{description}</p> : null}
      </div>
      {children ? <div className="mt-12">{children}</div> : null}
    </section>
  );
}

export function PageHero({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="border-b border-line bg-gradient-to-b from-primary-50/60 to-white">
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <p className="text-[13px] font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink md:text-5xl">{title}</h1>
        <p className="mt-5 text-lg leading-relaxed text-ink-3">{description}</p>
      </div>
    </div>
  );
}
