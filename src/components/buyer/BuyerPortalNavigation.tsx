"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/account", label: "My case", icon: "case" },
  { href: "/account/documents", label: "Documents & requests", icon: "documents" },
  { href: "/account/reservations", label: "History & messages", icon: "history" },
  { href: "/account/profile", label: "Profile & residence", icon: "profile" },
  { href: "/account/help", label: "Help & privacy", icon: "help" },
  { href: "/account/audit-history", label: "Account activity", icon: "activity" },
] as const;

type IconName = (typeof ITEMS)[number]["icon"] | "residences";

function PortalIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    case: "M3 6.5h5.5l1.7 2H17a1.5 1.5 0 0 1 1.5 1.5v5.5A1.5 1.5 0 0 1 17 17H4.5A1.5 1.5 0 0 1 3 15.5v-9Z",
    documents: "M6 3.5h6l4 4v9A1.5 1.5 0 0 1 14.5 18h-7A1.5 1.5 0 0 1 6 16.5v-13ZM12 3.5v4h4M8.5 11h5m-5 3h5",
    history: "M3.5 10a7 7 0 1 1 1.2 4M3.5 5.5V10H8m2-3v4l2.5 1.5",
    profile: "M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 17a6 6 0 0 1 12 0",
    help: "M10 18s6-3 6-8V5l-6-2-6 2v5c0 5 6 8 6 8Zm-1.5-9a1.6 1.6 0 1 1 2.8 1.1c-.7.7-1.3.8-1.3 1.9m0 2h.01",
    activity: "M3 10a7 7 0 1 1 2.1 5M3 4v5h5m2-5v6l3 2",
    residences: "M3 17h14M5 17V6l5-3 5 3v11M8 9h1m2 0h1m-4 3h1m2 0h1m-4 5v-3h3v3",
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0">
      <path d={paths[name]} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BuyerPortalNavigation() {
  const pathname = usePathname();

  return (
    <>
      <nav aria-label="Buyer portal" className="portal-nav-scroll flex gap-1 overflow-x-auto px-3 pb-2 md:grid md:overflow-visible md:px-0 md:pb-0">
        {ITEMS.map((item) => {
          const active =
            pathname === item.href || (item.href !== "/account" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-[13px] transition-colors md:w-full ${
                active
                  ? "border-[#C9A45C]/40 bg-[#C9A45C]/10 font-semibold text-[#E7D3A8]"
                  : "border-transparent text-[#B9C9D8] hover:border-white/10 hover:bg-white/[0.04] hover:text-white"
              }`}
            >
              <PortalIcon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mx-3 mb-3 border-t border-white/10 pt-2 lg:mx-0">
        <Link
          href="/residences"
          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-white/[0.04]"
        >
          <PortalIcon name="residences" />
          <span>Browse residences</span>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="ml-auto h-4 w-4 text-[#8CA3BA]">
            <path d="M5 15 15 5M7 5h8v8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </div>
    </>
  );
}
