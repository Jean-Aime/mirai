"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/account", label: "Overview", short: "Overview", icon: "case", key: "overview" },
  { href: "/account/legal", label: "Legal documents", short: "Legal", icon: "legal", key: "legal" },
  { href: "/account/kyc", label: "KYC verification", short: "KYC", icon: "kyc", key: "kyc" },
  { href: "/account/agreement", label: "Reservation agreement", short: "Agreement", icon: "agreement", key: "agreement" },
  { href: "/account/documents", label: "Payment & documents", short: "Documents", icon: "documents", key: "documents" },
  { href: "/account/reservations", label: "Application history", short: "History", icon: "history", key: "history" },
  { href: "/account/profile", label: "Profile & settings", short: "Profile", icon: "profile", key: "profile" },
  { href: "/account/help", label: "Help & privacy", short: "Help", icon: "help", key: "help" },
] as const;

type IconName = (typeof ITEMS)[number]["icon"] | "residences";

const ICON_PATHS: Record<IconName, string> = {
  case: "M3 6.5h5.5l1.7 2H17a1.5 1.5 0 0 1 1.5 1.5v5.5A1.5 1.5 0 0 1 17 17H4.5A1.5 1.5 0 0 1 3 15.5v-9Z",
  legal: "M6 3.5h6l4 4v9A1.5 1.5 0 0 1 14.5 18h-7A1.5 1.5 0 0 1 6 16.5v-13ZM12 3.5v4h4M8.5 12l1.8 1.8 3.2-3.4",
  kyc: "M3.5 5.5h13A1.5 1.5 0 0 1 18 7v6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 13V7a1.5 1.5 0 0 1 1.5-1.5ZM7 10a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 7 10Zm-2.5 2.7a3 3 0 0 1 5 0M11.5 8.5H16m-4.5 3H16",
  agreement: "M4.5 3.5h8l3 3v10a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1ZM12.5 3.5v3h3M6.5 10h6M6.5 13h4M13 15.5l1.5 1.5 2.5-3",
  documents: "M6 3.5h6l4 4v9A1.5 1.5 0 0 1 14.5 18h-7A1.5 1.5 0 0 1 6 16.5v-13ZM12 3.5v4h4M8.5 11h5m-5 3h5",
  history: "M3.5 10a7 7 0 1 1 1.2 4M3.5 5.5V10H8m2-3v4l2.5 1.5",
  profile: "M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 17a6 6 0 0 1 12 0",
  help: "M10 18s6-3 6-8V5l-6-2-6 2v5c0 5 6 8 6 8Zm-1.5-9a1.6 1.6 0 1 1 2.8 1.1c-.7.7-1.3.8-1.3 1.9m0 2h.01",
  residences: "M3 17h14M5 17V6l5-3 5 3v11M8 9h1m2 0h1m-4 3h1m2 0h1m-4 5v-3h3v3",
};

function PortalIcon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className ?? "h-4 w-4 shrink-0"}>
      <path d={ICON_PATHS[name]} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export type BuyerNavState = "done" | "action" | "idle";

export function BuyerPortalNavigation({ states = {} }: { states?: Partial<Record<string, BuyerNavState>> }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Buyer portal"
      className="portal-nav-scroll -mx-1 flex items-center gap-1 overflow-x-auto py-2.5"
    >
      {ITEMS.map((item) => {
        const active = pathname === item.href || (item.href !== "/account" && pathname.startsWith(`${item.href}/`));
        const state = states[item.key] ?? "idle";
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`group relative flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
              active
                ? "bg-[#244A3B] text-[#F8F7F3] shadow-[0_6px_16px_-8px_rgba(36,74,59,0.7)]"
                : "text-[#5C645E] hover:bg-[#EEF1EB] hover:text-[#202321]"
            }`}
          >
            <PortalIcon name={item.icon} className={`h-[15px] w-[15px] shrink-0 ${active ? "text-[#E3C98F]" : ""}`} />
            <span className="hidden sm:inline">{item.label}</span>
            <span className="sm:hidden">{item.short}</span>
            {state !== "idle" && (
              <span
                title={state === "done" ? "Completed" : "Action needed"}
                className={`ml-0.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                  state === "done"
                    ? active
                      ? "bg-[#9BD3B7]"
                      : "bg-[#2E8060]"
                    : active
                      ? "bg-[#F0D49A]"
                      : "bg-[#C58B35] ring-2 ring-[#C58B35]/20"
                }`}
              />
            )}
          </Link>
        );
      })}
      <span className="mx-1 hidden h-5 w-px shrink-0 bg-[#DDE3DA] lg:block" aria-hidden="true" />
      <Link
        href="/residences"
        className="flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-[12.5px] font-semibold text-[#244A3B] transition-colors hover:bg-[#E8EFEA]"
      >
        <PortalIcon name="residences" className="h-[15px] w-[15px] shrink-0" />
        <span className="hidden sm:inline">Browse residences</span>
        <span className="sm:hidden">Residences</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-3.5 w-3.5">
          <path d="M5 15 15 5M7 5h8v8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
    </nav>
  );
}
