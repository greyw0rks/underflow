"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import { cn } from "@/lib/format";

const NAV_LINKS = [
  { label: "Product", href: "#product" },
  { label: "Perspectives", href: "#privacy" },
  { label: "Demo", href: "/demo/compact" },
  { label: "Privacy", href: "#transparency" },
  { label: "Docs", href: "/docs" },
];

export function LandingHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className={cn("landing-header", scrolled && "is-scrolled")}>
      <div className="landing-header-inner">
        <Link href="/" className="brand-link" aria-label="UNDERFLOW home">
          <UnderflowLogo variant="light" size="md" />
        </Link>

        <nav className="landing-nav-links" aria-label="Landing navigation">
          {NAV_LINKS.map((link) => (
            <Link key={link.label} href={link.href} className="landing-nav-link">
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="landing-header-actions">
          
          <Link href="/app" className="btn btn-primary btn-sm landing-launch-btn">
            Launch app
            <ArrowUpRight size={16} strokeWidth={2.2} />
          </Link>
          <button
            className="landing-menu-toggle"
            type="button"
            aria-expanded={open}
            aria-controls="landing-mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      <div
        id="landing-mobile-menu"
        className={cn("landing-mobile-menu", open && "is-open")}
      >
        <div className="landing-mobile-menu-card">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="landing-mobile-link"
              onClick={() => setOpen(false)}
            >
              <span>{link.label}</span>
              <ArrowUpRight size={17} />
            </Link>
          ))}
          <div className="landing-mobile-menu-footer">
            <Link href="/docs#contracts" className="btn btn-secondary">Contracts</Link>
            <Link href="/app" className="btn btn-primary" onClick={() => setOpen(false)}>
              Launch app
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
