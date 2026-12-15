"use client";
import * as React from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const NAV = [["How it works", "/how-it-works"], ["Features", "/features"], ["AI", "/ai"], ["Industries", "/industries"], ["Pricing", "/pricing"], ["About", "/about"], ["Contact", "/contact"]];

export function MobileNav() {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="md:hidden">
      <button onClick={() => setOpen(!open)} className="rounded-full p-2 hover:bg-muted" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>
      {open ? (
        <div className="absolute inset-x-0 top-16 border-b border-line bg-white px-5 pb-5 shadow-[var(--shadow-pop)]">
          <nav className="flex flex-col py-2">{NAV.map(([l, h]) => <Link key={h} href={h} onClick={() => setOpen(false)} className="border-b border-line/60 py-3 text-[15px] text-ink">{l}</Link>)}</nav>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/login" className="rounded-full border border-line py-2.5 text-center text-sm font-medium">Log in</Link>
            <Link href="/register" className="rounded-full bg-primary py-2.5 text-center text-sm font-medium text-white">Start solving</Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
