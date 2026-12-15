"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FolderKanban, PlusCircle, Sparkles, Scale, Building2, FileText, LayoutTemplate, Users, Bell, Settings, Shield, Menu, X, LogOut, User, CreditCard, HelpCircle, ChevronDown } from "lucide-react";
import { Logo } from "@/components/marketing/chrome";
import { Avatar } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/app/projects", label: "My Projects", icon: FolderKanban },
  { href: "/app/projects/new", label: "Create Project", icon: PlusCircle },
  { href: "/app/solver", label: "AI Problem Solver", icon: Sparkles },
  { href: "/app/decisions", label: "Decision Center", icon: Scale },
  { href: "/app/company", label: "Company Workspace", icon: Building2 },
  { href: "/app/reports", label: "Reports", icon: FileText },
  { href: "/app/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/app/team", label: "Team", icon: Users },
  { href: "/app/notifications", label: "Notifications", icon: Bell, badge: true },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children, user, unread, isAdmin }: { children: React.ReactNode; user: { name: string; email: string; plan: string }; unread: number; isAdmin: boolean }) {
  const [open, setOpen] = React.useState(false);
  const path = usePathname();
  const [seenPath, setSeenPath] = React.useState(path);
  if (path !== seenPath) { setSeenPath(path); setOpen(false); }
  const active = (href: string, exact?: boolean) => exact ? path === href : href === "/app/projects" ? path === href || (path.startsWith("/app/projects/") && !path.startsWith("/app/projects/new")) : path.startsWith(href);

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3" aria-label="App">
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} aria-current={active(n.href, n.exact) ? "page" : undefined}
          className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition", active(n.href, n.exact) ? "bg-white text-ink shadow-[var(--shadow-card)]" : "text-ink-2 hover:bg-white/70 hover:text-ink")}>
          <n.icon className={cn("size-4", active(n.href, n.exact) ? "text-primary" : "text-ink-3")} />
          <span className="flex-1">{n.label}</span>
          {n.badge && unread > 0 ? <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span> : null}
        </Link>
      ))}
      {isAdmin ? (
        <Link href="/admin" className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium text-secondary hover:bg-white/70"><Shield className="size-4" />Platform admin</Link>
      ) : null}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-subtle">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-subtle py-5 lg:flex">
        <Link href="/app" className="mb-6 px-6"><Logo /></Link>
        {nav}
        <UserMenu user={user} />
      </aside>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-subtle py-5 shadow-[var(--shadow-pop)]">
            <div className="mb-6 flex items-center justify-between px-6"><Logo /><button onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button></div>
            {nav}
            <UserMenu user={user} />
          </aside>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/80 px-4 backdrop-blur-xl lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-full p-2 hover:bg-muted"><Menu className="size-5" /></button>
          <Link href="/app"><Logo /></Link>
          <Link href="/app/notifications" className="relative rounded-full p-2 hover:bg-muted" aria-label={`Notifications (${unread} unread)`}><Bell className="size-5" />{unread ? <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary" /> : null}</Link>
        </header>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

function UserMenu({ user }: { user: { name: string; email: string; plan: string } }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const items = [
    { href: "/app/settings", label: "Profile", icon: User }, { href: "/app/settings#account", label: "Account settings", icon: Settings },
    { href: "/app/company", label: "Organization settings", icon: Building2 }, { href: "/app/settings/billing", label: "Subscription", icon: CreditCard },
    { href: "/contact", label: "Help", icon: HelpCircle },
  ];
  return (
    <div ref={ref} className="relative mx-3 mt-4">
      {open ? (
        <div className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[var(--shadow-pop)]">
          {items.map((i) => <Link key={i.label} href={i.href} className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-ink-2 hover:bg-subtle"><i.icon className="size-4 text-ink-3" />{i.label}</Link>)}
          <form action="/auth/signout" method="post" className="border-t border-line"><button className="flex w-full items-center gap-2.5 px-3 py-2 text-[13px] text-danger hover:bg-subtle"><LogOut className="size-4" />Log out</button></form>
        </div>
      ) : null}
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-white">
        <Avatar name={user.name} />
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-ink">{user.name}</span><span className="block truncate text-[11.5px] text-ink-3">{user.plan} plan</span></span>
        <ChevronDown className="size-4 text-ink-3" />
      </button>
    </div>
  );
}
