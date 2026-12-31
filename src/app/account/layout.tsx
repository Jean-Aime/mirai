import Link from "next/link";
import { getBuyerSessionActor } from "@/lib/authz";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { BuyerSignOut } from "@/components/buyer/BuyerSignOut";
import { BuyerPortalNavigation, type BuyerNavState } from "@/components/buyer/BuyerPortalNavigation";

export const dynamic = "force-dynamic";

function statusStates(status: string | undefined): Partial<Record<string, BuyerNavState>> {
  if (!status || status === "REJECTED" || status === "CLOSED") return {};
  const done = (value: boolean): BuyerNavState => (value ? "done" : "idle");
  const order = [
    "REGISTERED",
    "PLEDGE_CREATED",
    "LEGAL_READ",
    "KYC_COMPLETED",
    "AWAITING_REVIEW",
    "CHANGES_REQUESTED",
    "APPROVED",
    "PAYMENT_SENT",
    "COMPLETE",
  ];
  const rank = order.indexOf(status);
  const reached = (step: string, doneAt?: string | Date | null) => {
    if (doneAt) return "done" as BuyerNavState;
    if (status === "CHANGES_REQUESTED" && step === "agreement") return "action" as BuyerNavState;
    const stepRank = order.indexOf(step);
    if (status === "COMPLETE") return "done" as BuyerNavState;
    if (step === "legal" && rank <= 1) return "action" as BuyerNavState;
    if (step === "kyc" && status === "LEGAL_READ") return "action" as BuyerNavState;
    if (step === "agreement" && status === "KYC_COMPLETED") return "action" as BuyerNavState;
    if (step === "documents" && ["APPROVED", "PAYMENT_SENT"].includes(status)) return "action" as BuyerNavState;
    return stepRank <= rank ? ("done" as BuyerNavState) : "idle";
  };
  return {
    legal: reached("legal"),
    kyc: status === "LEGAL_READ" ? "action" : reached("kyc"),
    agreement: reached("agreement"),
    documents: reached("documents"),
  };
}

export default async function BuyerAccountLayout({ children }: { children: React.ReactNode }) {
  const buyer = await getBuyerSessionActor();

  if (!buyer) {
    return (
      <div className="buyer-app flex min-h-dvh flex-col">
        <header className="border-b border-[#E4E8E1] bg-[#F8F7F3]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-[68px] max-w-[1240px] items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-[#244A3B] font-serif text-lg leading-none text-[#E3C98F]">
                M
              </span>
              <span className="flex flex-col leading-none">
                <span className="font-serif text-[19px] tracking-[0.2em] text-[#202321]">MIRAI</span>
                <span className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#7A827C]">
                  Private Client Portal
                </span>
              </span>
            </Link>
            <Link href="/" className="text-xs font-medium text-[#5C645E] transition-colors hover:text-[#202321]">
              ← Back to website
            </Link>
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-xl rounded-[26px] border border-[#E2E6DF] bg-white p-5 shadow-[0_30px_80px_-40px_rgba(32,50,40,0.35)] sm:p-8">
            {children}
          </div>
        </main>
        <footer className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center justify-between gap-2 px-4 pb-6 text-[11px] text-[#7A827C] sm:px-6">
          <span>© {new Date().getFullYear()} MIRAI Golf View Apartment</span>
          <span className="flex gap-3">
            <Link href="/privacy" className="hover:text-[#202321]">Privacy policy</Link>
            <Link href="/terms" className="hover:text-[#202321]">Terms</Link>
          </span>
        </footer>
      </div>
    );
  }

  let navStates: Partial<Record<string, BuyerNavState>> = {};
  try {
    const overview = await getBuyerPortalOverview(buyer.id);
    navStates = statusStates(overview.currentCase?.status);
  } catch {
    navStates = {};
  }

  const initials = buyer.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="buyer-app flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-[#E2E6DF] bg-[#F8F7F3]/88 backdrop-blur-xl">
        <div className="mx-auto flex h-[70px] max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/account" className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#244A3B] font-serif text-xl leading-none text-[#E3C98F] shadow-[0_8px_20px_-10px_rgba(36,74,59,0.8)]">
              M
            </span>
            <span className="flex min-w-0 flex-col leading-none">
              <span className="font-serif text-[21px] tracking-[0.2em] text-[#202321]">MIRAI</span>
              <span className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#7A827C]">
                Private Client Portal
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2.5 rounded-full border border-[#E0E5DD] bg-white py-1 pl-1 pr-3.5 sm:flex">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#EAF0EA] text-[11px] font-bold text-[#244A3B]">
                {initials || "M"}
              </span>
              <span className="hidden min-w-0 flex-col leading-tight lg:flex">
                <span className="max-w-[150px] truncate text-[12px] font-semibold text-[#202321]">{buyer.name}</span>
                <span className="max-w-[150px] truncate text-[10.5px] text-[#7A827C]">{buyer.email}</span>
              </span>
            </div>
            <BuyerSignOut />
          </div>
        </div>
      </header>

      <div className="sticky top-[70px] z-30 border-b border-[#E7EAE4] bg-[#F8F7F3]/82 backdrop-blur-xl">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <BuyerPortalNavigation states={navStates} />
        </div>
      </div>

      <main className="buyer-portal mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        {children}
      </main>

      <footer className="border-t border-[#E4E8E1] bg-[#F5F4EF]/70">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2 px-4 py-5 text-[11px] text-[#7A827C] sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} MIRAI Golf View Apartment · Private client access</span>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/privacy" className="hover:text-[#202321]">Privacy policy</Link>
            <Link href="/terms" className="hover:text-[#202321]">Terms</Link>
            <Link href="/account/help" className="hover:text-[#202321]">Client support</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
