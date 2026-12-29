import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { caseStatusLabel, isTerminalCaseStatus } from "@/lib/buyer-workflow";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { BuyerCaseForm } from "@/components/buyer/BuyerCaseForm";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile and residence interest" };

function residenceLabel(residence: {
  id: string;
  bedrooms: number;
  floorLabel: string;
  viewLabel: string;
  status: string;
  priceUsd: number | null;
}) {
  const status = residence.status.replaceAll("_", " ").toLowerCase();
  const price = residence.priceUsd
    ? ` · $${residence.priceUsd.toLocaleString("en-US")}`
    : "";
  return `${residence.id} · ${residence.bedrooms} bedrooms · ${residence.floorLabel} · ${status}${price}`;
}

function money(amount: number | null | undefined) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount ?? 0);
}

export default async function BuyerProfilePage() {
  const actor = await requireBuyerActor();
  const [{ buyer, currentCase }, residences] = await Promise.all([
    getBuyerPortalOverview(actor.id),
    prisma.residence.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, bedrooms: true, floorLabel: true, viewLabel: true, status: true, priceUsd: true },
    }),
  ]);

  const options = residences.map((residence) => ({
    id: residence.id,
    label: residenceLabel(residence),
  }));
  const currentResidenceId = currentCase?.residence?.id ?? "";
  if (currentResidenceId && !options.some((option) => option.id === currentResidenceId)) {
    const currentResidence = residences.find((residence) => residence.id === currentResidenceId);
    if (currentResidence) options.unshift({ id: currentResidence.id, label: residenceLabel(currentResidence) });
  }

  const canEdit = Boolean(currentCase && !isTerminalCaseStatus(currentCase.status));
  const canSubmit = Boolean(currentCase && ["DRAFT", "MORE_INFO_NEEDED"].includes(currentCase.status));
  const identityDocuments = currentCase?.documents.filter((document) => document.type === "IDENTITY") ?? [];
  const identityReviewed = identityDocuments.some((document) => document.status === "APPROVED");

  const initials = buyer.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="BUYER PORTAL"
        title="Profile & residence"
        description="Manage your contact details and review the residence attached to your case."
      />

      <div className="grid items-start gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <div className="flex items-center gap-3 border-b border-white/10 pb-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#C9A45C]/15 text-sm font-semibold text-[#E7D3A8]">
              {initials || "M"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="eyebrow">BUYER PROFILE</p>
              <h2 className="mt-0.5 truncate font-sans text-xl font-semibold tracking-tight text-white">{buyer.name}</h2>
            </div>
          </div>
          <div className="py-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Account email</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="break-all text-sm text-white">{buyer.email}</p>
              <span className={`chip ${buyer.emailVerifiedAt ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]" : "text-[#E7D3A8]"}`}>
                {buyer.emailVerifiedAt ? "Verified" : "Not verified"}
              </span>
            </div>
            <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
              This confirms control of your email address; identity review is separate.
            </p>
          </div>
          <div className="border-t border-white/10 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Identity & documents</p>
            <span className={`chip mt-2 ${identityReviewed ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]" : "text-[#E7D3A8]"}`}>
              {identityReviewed ? "Verified by staff" : "Not verified"}
            </span>
            <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">Uploading a file does not prove identity. Staff review is separate.</p>
          </div>
          <div className="border-t border-white/10 pt-4">
            {currentCase ? (
              canEdit ? (
                <details className="group">
                  <summary className="btn btn-ghost btn-sm w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                      <path d="m12.8 4.2 3 3M4 16l3.8-.8 8.5-8.5a2.1 2.1 0 0 0-3-3l-8.5 8.5L4 16Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Update profile
                  </summary>
                  <div className="mt-4 border-t border-white/10 pt-4">
                    <BuyerCaseForm
                      initialName={buyer.name}
                      initialPhone={buyer.phone ?? ""}
                      initialCountry={buyer.country ?? ""}
                      initialResidenceId={currentResidenceId}
                      residences={options}
                      canEdit={canEdit}
                      canSubmit={canSubmit}
                    />
                  </div>
                </details>
              ) : (
                <BuyerCaseForm
                  initialName={buyer.name}
                  initialPhone={buyer.phone ?? ""}
                  initialCountry={buyer.country ?? ""}
                  initialResidenceId={currentResidenceId}
                  residences={options}
                  canEdit={false}
                  canSubmit={false}
                />
              )
            ) : (
              <p className="text-xs leading-5 text-[#9FB3C8]">There is no active case to edit. Contact the MIRAI team if you need help.</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <p className="eyebrow">RESIDENCE OF INTEREST</p>
              <h2 className="mt-1.5 font-sans text-xl font-semibold tracking-tight text-white">
                {currentCase?.residence
                  ? `${currentCase.residence.id} · ${currentCase.residence.bedrooms} bedrooms · ${currentCase.residence.floorLabel}`
                  : "No residence selected"}
              </h2>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Price snapshot</p>
              <p className="mt-1 font-semibold text-[#E7D3A8]">
                {currentCase?.priceUsd !== null && currentCase?.priceUsd !== undefined
                  ? money(currentCase.priceUsd)
                  : "To be confirmed"}
              </p>
            </div>
          </div>

          {currentCase ? (
            <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Reservation</p>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {["RESERVATION_IN_PROGRESS", "PAYMENT_EVIDENCE_SUBMITTED", "PAYMENT_CONFIRMED", "COMPLETE", "COMPLETED"].includes(currentCase.status)
                      ? "In progress"
                      : "Not reserved"}
                  </p>
                  <p className="mt-1 text-[11px] leading-4 text-[#8CA3BA]">Only staff can start or confirm a reservation.</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Confirmed payments</p>
                  <p className="mt-1 text-lg font-semibold text-white">{money(currentCase.confirmedAmountUsd)}</p>
                  <p className="mt-1 text-[11px] leading-4 text-[#8CA3BA]">Confirmed by MIRAI staff.</p>
                </div>
              </div>
              <p className="mt-3 rounded-xl border border-white/10 bg-[#0A1622]/45 p-3 text-xs leading-5 text-[#9FB3C8]">
                Only MIRAI staff can begin or confirm a reservation. An approved case is not a signed contract or transfer of ownership.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Case reference</p>
                  <p className="mt-1 break-all font-mono text-xs text-[#C6D3E0]">{currentCase.id}</p>
                </div>
                <Link href="/account/reservations" className="btn btn-ghost btn-sm">History & messages</Link>
              </div>
            </>
          ) : (
            <div className="mt-4 rounded-xl border border-white/10 bg-[#0A1622]/60 p-4">
              <p className="text-sm leading-5 text-[#9FB3C8]">A residence will appear here after it is added to a case.</p>
              <Link href="/residences" className="mt-3 inline-flex text-sm font-medium text-[#E7D3A8] hover:text-white">
                Explore residences
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
