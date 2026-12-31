"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cx } from "@/lib/format";

const LINKS = [
  { href: "/residences", label: "Residences" },
  { href: "/buying", label: "Buying guide" },
  { href: "/amenities", label: "Amenities" },
  { href: "/location", label: "Location" },
  { href: "/gallery", label: "Gallery" },
  { href: "/3d-design", label: "3D apartment tour" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const isBuyerAuthPage = pathname === "/account/login" || pathname === "/account/register";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A1622]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-5">
        <Link href="/" className="flex shrink-0 flex-col leading-none" aria-label="MIRAI Golf View Apartment home">
          <span className="display text-lg tracking-[0.28em] text-[#C9A45C] sm:text-[20px] sm:tracking-[0.3em]">MIRAI</span>
          <span className="mt-1 hidden text-[9px] uppercase tracking-[0.18em] text-[#8CA3BA] sm:block">
            Golf View Apartment · Kigali
          </span>
        </Link>

        {!isBuyerAuthPage && (
          <nav className="hidden items-center gap-5 xl:flex" aria-label="Main">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cx(
                  "text-[13px] font-medium tracking-wide transition-colors",
                  pathname === link.href ? "text-white" : "text-[#9FB3C8] hover:text-white"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/account/login"
            className={cx(
              "whitespace-nowrap px-2 py-2 text-xs font-medium transition-colors sm:text-[13px]",
              pathname === "/account/login" ? "text-white" : "text-[#9FB3C8] hover:text-white"
            )}
          >
            Sign in
          </Link>
          <Link href="/account/register" className="btn btn-gold btn-sm">
            Register
          </Link>
          {!isBuyerAuthPage && (
            <button
              type="button"
              className="ml-1 inline-flex size-9 items-center justify-center rounded-full border border-white/15 text-[#D9E4F0] transition-colors hover:bg-white/5 xl:hidden"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-site-navigation"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 fill-none stroke-current" strokeWidth="1.7">
                {menuOpen ? <path d="m5 5 10 10M15 5 5 15" /> : <path d="M3 5h14M3 10h14M3 15h14" />}
              </svg>
            </button>
          )}
        </div>
      </div>

      {!isBuyerAuthPage && menuOpen && (
        <nav id="mobile-site-navigation" className="border-t border-white/[0.06] px-4 py-3 xl:hidden" aria-label="Site">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2 sm:grid-cols-3">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className={cx(
                  "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  pathname === link.href
                    ? "bg-white/[0.06] text-[#C9A45C]"
                    : "text-[#9FB3C8] hover:bg-white/[0.04] hover:text-white"
                )}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
