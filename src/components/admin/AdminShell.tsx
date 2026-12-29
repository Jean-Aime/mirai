"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { can, type Permission } from "@/lib/rbac";
import { cx, initials } from "@/lib/format";
import { ROLE_LABELS, SITE, type Actor, type SearchResult } from "@/lib/types";

const ICON_PATHS: Record<string, string> = {
  dashboard: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  building: "M4 21V5l8-3v19M12 8h8v13M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2",
  inbox: "M3 13l3-8h12l3 8v6H3zM3 13h5l1 2h6l1-2h5",
  image: "M4 5h16v14H4zM4 16l4-4 4 4 3-3 5 5M9 10a1.2 1.2 0 100-2.4A1.2 1.2 0 009 10z",
  content: "M4 6h16M4 12h16M4 18h10",
  settings: "M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5",
  external: "M14 4h6v6M20 4l-9 9M18 14v5H5V6h5",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
};

function NavIcon({ name, className }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? "h-[18px] w-[18px]"}
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name] ?? ""} />
    </svg>
  );
}

const NAV: { href: string; label: string; icon: string; permission: Permission }[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard", permission: "viewDashboard" },
  { href: "/admin/residences", label: "Residences", icon: "building", permission: "viewResidences" },
  { href: "/admin/buyers", label: "Buyers & cases", icon: "building", permission: "manageBuyerReservations" },
  { href: "/admin/enquiries", label: "Enquiries", icon: "inbox", permission: "viewEnquiries" },
  { href: "/admin/media", label: "Media", icon: "image", permission: "viewMedia" },
  { href: "/admin/content", label: "Content", icon: "content", permission: "viewDashboard" },
  { href: "/admin/settings", label: "Settings", icon: "settings", permission: "manageUsers" },
];

const CRUMBS: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/residences": "Residences",
  "/admin/buyers": "Buyers & cases",
  "/admin/enquiries": "Enquiries",
  "/admin/media": "Media",
  "/admin/content": "Content",
  "/admin/settings": "Settings",
};

export function AdminShell({ actor, children }: { actor: Actor; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [cursor, setCursor] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const navItems = useMemo(() => NAV.filter((item) => can(actor, item.permission)), [actor]);
  const crumb =
    Object.keys(CRUMBS)
      .filter((key) => (key === "/admin" ? pathname === "/admin" : pathname.startsWith(key)))
      .sort((a, b) => b.length - a.length)[0] ?? "/admin";

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Global Cmd/Ctrl+K listener.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
      if (e.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      setQuery("");
      setResults([]);
      setCursor(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [paletteOpen]);

  useEffect(() => {
    if (!paletteOpen) return;
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const handle = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        const data = await res.json().catch(() => null);
        setResults(Array.isArray(data?.results) ? (data.results as SearchResult[]) : []);
        setCursor(0);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => window.clearTimeout(handle);
  }, [query, paletteOpen]);

  const go = (href: string) => {
    setPaletteOpen(false);
    router.push(href);
  };

  return (
    <div className="min-h-screen bg-[#0A1622]">
      {/* Sidebar */}
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-50 flex w-[240px] flex-col border-r border-white/10 bg-[#071019] transition-transform duration-200 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="display text-[17px] tracking-[0.24em] text-[#C9A45C]">{SITE.brand}</span>
            <span className="rounded border border-white/15 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.18em] text-[#8CA3BA]">
              {SITE.adminBadge}
            </span>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1.5 text-[#8CA3BA] hover:bg-white/5 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <NavIcon name="close" />
          </button>
        </div>
        <div className="px-5 pb-4 text-[10px] uppercase tracking-[0.2em] text-[#5C7288]">
          Web Management
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {navItems.map((item) => {
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cx(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                  active
                    ? "bg-[#0F1E2E] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                    : "text-[#8CA3BA] hover:bg-white/[0.04] hover:text-white"
                )}
              >
                <NavIcon name={item.icon} className={cx("h-[18px] w-[18px]", active && "text-[#C9A45C]")} />
                {item.label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#9FD0F2]" />}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C9A45C]/40 bg-[#C9A45C]/10 text-xs font-semibold text-[#E7D3A8]">
              {initials(actor.name)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-white">{actor.name}</div>
              <div className="truncate text-[11px] text-[#8CA3BA]">{ROLE_LABELS[actor.role]}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/account/login" })}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-white/10 px-3 py-2 text-xs font-medium text-[#B9C8D8] transition-colors hover:bg-white/5 hover:text-white"
          >
            <NavIcon name="logout" className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main column */}
      <div className="lg:pl-[240px]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/10 bg-[#0A1622]/90 px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            className="rounded-lg border border-white/10 p-2 text-[#B9C8D8] hover:bg-white/5 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <NavIcon name="menu" />
          </button>

          <div className="hidden min-w-0 items-center gap-2 text-xs text-[#8CA3BA] sm:flex">
            <span className="uppercase tracking-[0.16em]">Admin</span>
            <span className="text-white/25">/</span>
            <span className="truncate font-medium text-[#E8EEF5]">{CRUMBS[crumb] ?? "Dashboard"}</span>
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2 rounded-full border border-white/10 bg-[#0F1E2E] px-3.5 py-2 text-xs text-[#8CA3BA] transition-colors hover:border-white/20 hover:text-white"
            >
              <NavIcon name="search" className="h-4 w-4" />
              <span className="hidden sm:inline">Search units, leads, POIs…</span>
              <span className="sm:hidden">Search</span>
              <kbd className="ml-1 hidden rounded border border-white/10 bg-black/20 px-1.5 py-0.5 font-mono text-[10px] text-[#8CA3BA] md:inline">
                ⌘K
              </kbd>
            </button>

            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-[#B9C8D8] transition-colors hover:bg-white/5 hover:text-white md:inline-flex"
            >
              View Live Site <NavIcon name="external" className="h-3.5 w-3.5" />
            </a>

            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#0F1E2E] py-1 pl-1 pr-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C9A45C]/15 text-[10px] font-semibold text-[#E7D3A8]">
                {initials(actor.name)}
              </span>
              <span className="hidden text-[11px] font-medium text-[#C9D6E4] sm:inline">
                {ROLE_LABELS[actor.role]}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>

      {/* Command palette */}
      {paletteOpen && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setPaletteOpen(false)} />
          <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#0F1E2E] shadow-2xl">
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
              <NavIcon name="search" className="h-4 w-4 text-[#8CA3BA]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setCursor((c) => Math.min(results.length - 1, c + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setCursor((c) => Math.max(0, c - 1));
                  } else if (e.key === "Enter" && results[cursor]) {
                    e.preventDefault();
                    go(results[cursor].href);
                  }
                }}
                placeholder="Jump to unit C1, a lead name, or a POI…"
                className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#5C7288]"
              />
              <kbd className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#8CA3BA]">ESC</kbd>
            </div>
            <div className="max-h-[52vh] overflow-y-auto p-2">
              {!query.trim() && (
                <div className="px-3 py-6 text-center text-xs text-[#8CA3BA]">
                  Search by unit code (C1, PH A), lead name, email or POI.
                </div>
              )}
              {query.trim() && loading && results.length === 0 && (
                <div className="px-3 py-6 text-center text-xs text-[#8CA3BA]">Searching…</div>
              )}
              {query.trim() && !loading && results.length === 0 && (
                <div className="px-3 py-6 text-center text-xs text-[#8CA3BA]">No matches.</div>
              )}
              {results.map((result, index) => {
                const prev = results[index - 1];
                const showGroup = !prev || prev.group !== result.group;
                return (
                  <div key={`${result.href}-${result.label}-${index}`}>
                    {showGroup && (
                      <div className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5C7288]">
                        {result.group}
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setCursor(index)}
                      onClick={() => go(result.href)}
                      className={cx(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors",
                        index === cursor ? "bg-white/[0.07] text-white" : "text-[#C9D6E4]"
                      )}
                    >
                      <span className="truncate font-medium">{result.label}</span>
                      <span className="shrink-0 text-[11px] text-[#8CA3BA]">{result.sublabel}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
