import Link from "next/link";
import { getBuyerSessionActor } from "@/lib/authz";
import { BuyerSignOut } from "@/components/buyer/BuyerSignOut";

const NAV_ITEMS = [
  { href: "/account", label: "My residence" },
  { href: "/residences", label: "Browse residences" },
  { href: "/account/reservations", label: "Request history" },
  { href: "/account/kyc", label: "KYC documents" },
  { href: "/account/documents", label: "Documents" },
  { href: "/account/audit-history", label: "Audit history" },
  { href: "/account/profile", label: "Profile & security" },
];

export default async function BuyerAccountLayout({ children }: { children: React.ReactNode }) {
  const buyer = await getBuyerSessionActor();

  return (
    <div className="min-h-screen bg-[#0A1622]">
      <header className="border-b border-white/10 bg-[#07111A]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-4">
          <Link href="/" className="flex flex-col leading-none">
            <span className="display text-xl tracking-[0.3em] text-[#C9A45C]">MIRAI</span>
            <span className="mt-1 text-[9px] uppercase tracking-[0.18em] text-[#8CA3BA]">Golf View Apartment · Kigali</span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/" className="hidden text-[#9FB3C8] hover:text-white sm:inline">View website</Link>
            {buyer ? <BuyerSignOut /> : <Link href="/account/login" className="text-[#E7D3A8] hover:text-white">Buyer sign in</Link>}
          </div>
        </div>
      </header>

      {buyer ? (
        <div className="mx-auto grid max-w-7xl gap-7 px-5 py-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:py-10">
          <aside className="space-y-5">
            <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
              <p className="eyebrow">BUYER PORTAL</p>
              <p className="mt-2 truncate font-medium text-white">{buyer.name}</p>
              <p className="mt-1 truncate text-xs text-[#8CA3BA]">{buyer.email}</p>
            </div>
            <nav aria-label="Buyer portal" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-xl border border-white/10 px-3 py-2.5 text-sm text-[#B9C9D8] transition-colors hover:border-[#C9A45C]/50 hover:text-white"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </aside>
          <main className="min-w-0">{children}</main>
        </div>
      ) : (
        <main className="mx-auto flex min-h-[calc(100vh-74px)] max-w-6xl items-center justify-center px-5 py-12">
          <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-[#0D1D2B] p-6 shadow-2xl sm:p-9">
            {children}
          </div>
        </main>
      )}
    </div>
  );
}
