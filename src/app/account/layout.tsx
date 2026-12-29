import Link from "next/link";
import { getBuyerSessionActor } from "@/lib/authz";
import { BuyerSignOut } from "@/components/buyer/BuyerSignOut";
import { BuyerPortalNavigation } from "@/components/buyer/BuyerPortalNavigation";
import { SiteHeader } from "@/components/public/SiteHeader";

export default async function BuyerAccountLayout({ children }: { children: React.ReactNode }) {
  const buyer = await getBuyerSessionActor();

  if (!buyer) {
    return (
      <div className="min-h-dvh bg-[#0A1622]">
        <SiteHeader />
        <main className="mx-auto flex min-h-[calc(100dvh-65px)] max-w-6xl items-center justify-center px-3 py-0 sm:px-5 sm:py-4">
          <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-[#0D1D2B] p-3 shadow-2xl sm:p-6">
            {children}
          </div>
        </main>
      </div>
    );
  }

  const initials = buyer.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-dvh bg-[#0A1622] md:grid md:grid-cols-[210px_minmax(0,1fr)]">
      <aside className="relative z-10 border-b border-white/10 bg-[#07111A] md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3 md:px-4 md:pb-4 md:pt-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#C9A45C] text-sm font-bold text-[#07111A]">M</span>
            <span className="flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-wide text-white">MIRAI</span>
              <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.16em] text-[#8CA3BA]">Buyer portal</span>
            </span>
          </Link>
          <div className="md:hidden">
            <BuyerSignOut />
          </div>
        </div>

        <div className="px-3 pb-3 md:px-3">
          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-[#0D1D2B] p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#C9A45C]/15 text-xs font-semibold text-[#E7D3A8]">
              {initials || "M"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold uppercase tracking-wide text-white">{buyer.name}</span>
              <span className="mt-1 block truncate text-[11px] text-[#8CA3BA]">{buyer.email}</span>
            </span>
            <span className="hidden md:block">
              <BuyerSignOut />
            </span>
          </div>
        </div>

        <BuyerPortalNavigation />

        <div className="hidden border-t border-white/10 px-4 py-4 text-[11px] leading-5 text-[#8CA3BA] md:mt-auto md:block">
          <div className="flex flex-wrap gap-x-2">
            <Link href="/privacy" className="hover:text-white">Privacy policy</Link>
            <span aria-hidden="true">·</span>
            <Link href="/terms" className="hover:text-white">Terms</Link>
          </div>
          <Link href="/enquire" className="mt-1 inline-block hover:text-white">Contact the team</Link>
        </div>
      </aside>

      <div className="min-w-0">
        <main className="buyer-portal mx-auto min-h-[calc(100dvh-180px)] w-full max-w-[1480px] px-4 py-5 sm:px-6 sm:py-7 md:min-h-dvh md:px-3 md:py-6 lg:px-5 lg:py-8 xl:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
