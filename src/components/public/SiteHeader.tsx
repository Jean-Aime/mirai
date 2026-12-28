"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/format";

const LINKS = [
  { href: "/residences", label: "Residences" },
  { href: "/buying", label: "Buying" },
  { href: "/amenities", label: "Amenities" },
  { href: "/location", label: "Location" },
  { href: "/gallery", label: "Gallery" },
  { href: "/3d-design", label: "3D Design" },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A1622]/88 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" className="flex shrink-0 flex-col leading-none" aria-label="MIRAI Golf View Apartment home">
          <span className="display text-[20px] tracking-[0.3em] text-[#C9A45C]">MIRAI</span>
          <span className="mt-1 text-[9px] uppercase tracking-[0.18em] text-[#8CA3BA]">
            Golf View Apartment · Kigali
          </span>
        </Link>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main">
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

        <div className="flex shrink-0 items-center gap-2">
          <Link href="/enquire" className="btn btn-gold btn-sm">
            Enquire
          </Link>
        </div>
      </div>

      <nav
        className="flex gap-5 overflow-x-auto border-t border-white/[0.06] px-5 py-2.5 lg:hidden"
        aria-label="Mobile"
      >
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={cx(
              "whitespace-nowrap text-xs font-medium transition-colors",
              pathname === link.href ? "text-[#C9A45C]" : "text-[#9FB3C8]"
            )}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
