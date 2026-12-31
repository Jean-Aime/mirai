"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { can, type Permission } from "@/lib/rbac";
import { cx, initials } from "@/lib/format";
import { ROLE_LABELS, SITE, type Actor, type SearchResult } from "@/lib/types";

const ICON_PATHS: Record<string, string> = {
  dashboard: "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z",
  users: "M9 11a3.4 3.4 0 100-6.8A3.4 3.4 0 009 11zM3 19.5a6 6 0 0112 0M16.5 11.2a2.7 2.7 0 000-5.4M18 19.5a5 5 0 00-2.2-4.1",
  shield: "M12 3l7 3v5.5c0 4.6-3 7.7-7 9.5-4-1.8-7-4.9-7-9.5V6l7-3zM9 12l2 2 4-4",
  file: "M7 3.5h7l4 4V20a1 1 0 01-1 1H7a1 1 0 01-1-1V4.5a1 1 0 011-1zM14 3.5v4h4M9 12h6M9 15.5h6M9 19h4",
  wallet: "M3.5 7.5h15a1.5 1.5 0 011.5 1.5v9a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 012 18V9a1.5 1.5 0 011.5-1.5zM2 9V7a2 2 0 012-2h12M16 14h2.5",
  check: "M4 12.5l5 5L20 6.5",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M7 14.5v5",
  building: "M4 21V5l8-3v19M12 8h8v13M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2",
  inbox: "M3 13l3-8h12l3 8v6H3zM3 13h5l1 2h6l1-2h5",
  image: "M4 5h16v14H4zM4 16l4-4 4 4 3-3 5 5M9 10a1.2 1.2 0 100-2.4A1.2 1.2 0 009 10z",
  content: "M5 4.5h14M5 9.5h14M5 14.5h9M5 19.5h6",
  settings: "M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM12 2.5v2.7M12 18.8v2.7M4.6 4.6l1.9 1.9M17.5 17.5l1.9 1.9M2.5 12h2.7M18.8 12h2.7M4.6 19.4l1.9-1.9M17.5 6.5l1.9-1.9",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5",
  external: "M14 4h6v6M20 4l-9 9M18 14v5H5V6h5",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  collapse: "M15 5l-7 7 7 7",
  expand: "M9 5l7 7-7 7",
};

function NavIcon({ name, className }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? "h-[18px] w-[18px]"}
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name] ?? ""} />
    </svg>
  );
}

interface NavItem {
  href: string;
  label: string;
  icon: string;
  permission: Permission;
  queue?: string;
  exact?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [{ href: "/admin", label: "Dashboard", icon: "dashboard", permission: "viewDashboard", exact: true }],
  },
  {
    label: "Buyer management",
    items: [
      { href: "/admin/buyers", label: "Buyer applications", icon: "users", permission: "manageBuyerReservations" },
      { href: "/admin/buyers?queue=kyc", label: "KYC verification", icon: "shield", permission: "manageBuyerReservations", queue: "kyc" },
      { href: "/admin/buyers?queue=agreements", label: "Agreement review", icon: "file", permission: "manageBuyerReservations", queue: "agreements" },
      { href: "/admin/buyers?queue=payments", label: "Payment verification", icon: "wallet", permission: "manageBuyerReservations", queue: "payments" },
      { href: "/admin/buyers?queue=complete", label: "Completed files", icon: "check", permission: "manageBuyerReservations", queue: "complete" },
    ],
  },
  {
    label: "Program configuration",
    items: [
      { href: "/admin/buyers/settings", label: "Buyer program & documents", icon: "sliders", permission: "manageBuyerReservations" },
    ],
  },
  {
    label: "Sales & property",
    items: [
      { href: "/admin/residences", label: "Residences", icon: "building", permission: "viewResidences" },
      { href: "/admin/enquiries", label: "Enquiries & CRM", icon: "inbox", permission: "viewEnquiries" },
      { href: "/admin/media", label: "Media library", icon: "image", permission: "viewMedia" },
      { href: "/admin/content", label: "Website content", icon: "content", permission: "viewDashboard" },
    ],
  },
  {
    label: "System",
    items: [{ href: "/admin/settings", label: "Settings & audit", icon: "settings", permission: "manageUsers" }],
  },
];

const CRUMBS: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/residences": "Residences",
  "/admin/buyers": "Buyer applications",
  "/admin/buyers/settings": "Buyer program & documents",
  "/admin/enquiries": "Enquiries & CRM",
  "/admin/media": "Media library",
  "/admin/content": "Website content",
  "/admin/settings": "Settings & audit",
};

export function AdminShell({ actor, children }: { actor: Actor; children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [cursor, setCursor] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const currentQueue = searchParams.get("queue") ?? "";

  useEffect(() => {
    try {
      if (window.localStorage.getItem("mirai-admin-sidebar") === "collapsed") setCollapsed(true);
    } catch {
      // ignore storage failure
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem("mirai-admin-sidebar", next ? "collapsed" : "expanded");
      } catch {
        // ignore
      }
      return next;
    });
  }

  const navGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => can(actor, item.permission)),
      })).filter((group) => group.items.length > 0),
    [actor]
  );

  const crumb =
    Object.keys(CRUMBS)
      .filter((key) => (key === "/admin" ? pathname === "/admin" : pathname.startsWith(key)))
      .sort((a, b) => b.length - a.length)[0] ?? "/admin";

  const queueLabel =
    pathname === "/admin/buyers"
      ? navGroups
          .flatMap((group) => group.items)
          .find((item) => item.queue && item.queue === currentQueue)?.label
      : null;

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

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

  function isActive(item: NavItem) {
    if (item.href === "/admin") return pathname === "/admin";
    if (item.queue) return pathname === "/admin/buyers" && currentQueue === item.queue;
    if (item.href === "/admin/buyers") return pathname === "/admin/buyers" && !currentQueue;
    if (item.href === "/admin/buyers/settings") return pathname.startsWith("/admin/buyers/settings");
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  return (
    <div className="admin-app min-h-screen">
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-[#1B2621] text-[#F8F7F3] shadow-[12px_0_40px_-28px_rgba(15,25,20,0.55)] transition-[transform,width] duration-200 lg:translate-x-0",
          collapsed ? "lg:w-[84px]" : "lg:w-[272px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-[72px] items-center justify-between gap-2 px-5">
          <Link href="/admin" className="flex min-w-0 items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-[#D9B979]/30 bg-[#D9B979]/10 font-serif text-lg leading-none text-[#E3C98F]">
              M
            </span>
            <span className={cx("flex min-w-0 flex-col leading-none", collapsed && "lg:hidden")}>
              <span className="font-serif text-[19px] tracking-[0.2em] text-[#F8F7F3]">{SITE.brand}</span>
              <span className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#9DB0A4]">
                {SITE.adminBadge} Console
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1.5 text-[#9DB0A4] hover:bg-[#FFFFFF]/[0.06] hover:text-[#F8F7F3] lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <NavIcon name="close" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-1" aria-label="Admin navigation">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p
                className={cx(
                  "mb-1.5 px-3 text-[9.5px] font-bold uppercase tracking-[0.18em] text-[#82968B]",
                  collapsed && "lg:hidden"
                )}
              >
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "group relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13px] font-medium transition-colors",
                        collapsed && "lg:justify-center lg:px-0",
                        active
                          ? "bg-[#2A3A32] text-[#F8F7F3] shadow-[inset_0_0_0_1px_rgba(217,185,121,0.18)]"
                          : "text-[#A9B8AF] hover:bg-[#FFFFFF]/[0.05] hover:text-[#F8F7F3]"
                      )}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#D9B979]" />
                      )}
                      <NavIcon
                        name={item.icon}
                        className={cx("h-[17px] w-[17px] shrink-0", active ? "text-[#E3C98F]" : "text-[#8FA398] group-hover:text-[#C8D4CD]")}
                      />
                      <span className={cx("truncate", collapsed && "lg:hidden")}>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#FFFFFF]/[0.08] p-3">
          <div className={cx("flex items-center gap-3 rounded-[12px] bg-[#FFFFFF]/[0.04] p-2.5", collapsed && "lg:justify-center lg:p-2")}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D9B979]/35 bg-[#D9B979]/12 text-[11px] font-bold text-[#E3C98F]">
              {initials(actor.name)}
            </div>
            <div className={cx("min-w-0 flex-1", collapsed && "lg:hidden")}>
              <div className="truncate text-[12.5px] font-semibold text-[#F8F7F3]">{actor.name}</div>
              <div className="truncate text-[10.5px] text-[#9DB0A4]">{ROLE_LABELS[actor.role]}</div>
            </div>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/account/login" })}
              title="Sign out"
              aria-label="Sign out"
              className={cx(
                "rounded-lg p-2 text-[#9DB0A4] transition-colors hover:bg-[#FFFFFF]/[0.07] hover:text-[#F8F7F3]",
                collapsed ? "lg:hidden" : "hidden sm:block"
              )}
            >
              <NavIcon name="logout" className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/account/login" })}
            className={cx(
              "mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-[#FFFFFF]/[0.1] px-3 py-2 text-[11.5px] font-medium text-[#B9C4BC] transition-colors hover:bg-[#FFFFFF]/[0.05] hover:text-[#F8F7F3]",
              collapsed ? "lg:hidden" : "sm:hidden"
            )}
          >
            <NavIcon name="logout" className="h-3.5 w-3.5" /> Sign out
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="mt-2 hidden w-full items-center justify-center gap-2 rounded-lg border border-[#FFFFFF]/[0.08] px-3 py-2 text-[11px] font-medium text-[#9DB0A4] transition-colors hover:bg-[#FFFFFF]/[0.05] hover:text-[#F8F7F3] lg:flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <NavIcon name={collapsed ? "expand" : "collapse"} className="h-3.5 w-3.5" />
            <span className={cx(collapsed && "hidden")}>Collapse sidebar</span>
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#101713]/55 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className={cx("transition-[padding] duration-200", collapsed ? "lg:pl-[84px]" : "lg:pl-[272px]")}>
        <header className="sticky top-0 z-30 flex h-[64px] items-center gap-3 border-b border-[#E1E6DE]/80 bg-[#F8F9F6]/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            type="button"
            className="rounded-[10px] border border-[#DBE1D8] bg-white p-2 text-[#3D453F] hover:bg-[#F2F4EF] lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <NavIcon name="menu" />
          </button>

          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-xs sm:flex">
            <span className="font-semibold uppercase tracking-[0.16em] text-[#7C847E]">Admin</span>
            <span className="text-[#B4BCB5]">/</span>
            <span className="truncate font-medium text-[#202321]">
              {queueLabel ?? CRUMBS[crumb] ?? "Dashboard"}
            </span>
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2 rounded-full border border-[#DBE1D8] bg-white px-3.5 py-2 text-xs text-[#6E746F] shadow-[0_1px_2px_rgba(32,35,33,0.04)] transition-colors hover:border-[#C2CBC0] hover:text-[#202321]"
            >
              <NavIcon name="search" className="h-4 w-4" />
              <span className="hidden sm:inline">Search anything…</span>
              <span className="sm:hidden">Search</span>
              <kbd className="ml-1 hidden rounded border border-[#E1E6DE] bg-[#F6F7F4] px-1.5 py-0.5 font-mono text-[10px] text-[#6E746F] md:inline">
                ⌘K
              </kbd>
            </button>

            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-[#4D554F] transition-colors hover:bg-[#ECEFE9] hover:text-[#202321] md:inline-flex"
            >
              View live site <NavIcon name="external" className="h-3.5 w-3.5" />
            </a>

            <div className="hidden items-center gap-2 rounded-full border border-[#DBE1D8] bg-white py-1 pl-1 pr-3 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#244A3B] text-[10px] font-bold text-[#F8F7F3]">
                {initials(actor.name)}
              </span>
              <span className="text-[11px] font-semibold text-[#3D453F]">{ROLE_LABELS[actor.role]}</span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-7 lg:px-8">{children}</main>
      </div>

      {paletteOpen && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Global search">
          <div className="absolute inset-0 bg-[#101713]/55 backdrop-blur-sm" onClick={() => setPaletteOpen(false)} />
          <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-[#E1E6DE] bg-white shadow-[0_32px_90px_-24px_rgba(20,30,25,0.5)] animate-[softIn_0.18s_ease-out]">
            <div className="flex items-center gap-3 border-b border-[#E8ECE5] px-4 py-3.5">
              <NavIcon name="search" className="h-4 w-4 text-[#6E746F]" />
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
                placeholder="Search units, buyers, leads or locations…"
                className="flex-1 bg-transparent text-sm text-[#202321] outline-none placeholder:text-[#98A099]"
              />
              <kbd className="rounded border border-[#E1E6DE] bg-[#F6F7F4] px-1.5 py-0.5 font-mono text-[10px] text-[#6E746F]">ESC</kbd>
            </div>
            <div className="max-h-[52vh] overflow-y-auto p-2">
              {!query.trim() && (
                <div className="px-3 py-7 text-center text-xs text-[#6E746F]">
                  Search by unit code (C1, PH A), buyer name, Buyer ID, email or location.
                </div>
              )}
              {query.trim() && loading && results.length === 0 && (
                <div className="px-3 py-7 text-center text-xs text-[#6E746F]">Searching…</div>
              )}
              {query.trim() && !loading && results.length === 0 && (
                <div className="px-3 py-7 text-center text-xs text-[#6E746F]">No matches found.</div>
              )}
              {results.map((result, index) => {
                const prev = results[index - 1];
                const showGroup = !prev || prev.group !== result.group;
                return (
                  <div key={`${result.href}-${result.label}-${index}`}>
                    {showGroup && (
                      <div className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8E7038]">
                        {result.group}
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setCursor(index)}
                      onClick={() => go(result.href)}
                      className={cx(
                        "flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm transition-colors",
                        index === cursor ? "bg-[#F1F4EF] text-[#202321]" : "text-[#4D554F]"
                      )}
                    >
                      <span className="truncate font-medium">{result.label}</span>
                      <span className="shrink-0 text-[11px] text-[#6E746F]">{result.sublabel}</span>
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
