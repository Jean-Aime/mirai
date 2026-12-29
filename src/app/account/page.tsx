import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import {
  BUYER_TRACKER_STEPS,
  buyerTrackerStepIndex,
  caseStatusDescription,
  caseStatusLabel,
  DOCUMENT_REQUEST_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/buyer-workflow";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { CaseResponseForm } from "@/components/buyer/CaseResponseForm";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";
import { BuyerCopyButton } from "@/components/buyer/BuyerCopyButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "My buyer case" };

function money(amount: number | null | undefined) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount ?? 0);
}

function nextAction(status: string): string {
  switch (status) {
    case "DRAFT":
      return "Complete your profile and residence interest, then submit your case.";
    case "DOCUMENTS_REQUESTED":
      return "Upload the requested documents in Documents & requests.";
    case "MORE_INFO_NEEDED":
      return "Read the staff message and send your response below.";
    case "SUBMITTED":
    case "AWAITING_REVIEW":
      return "Wait for staff review. We will list any request here.";
    case "APPROVED_TO_PROCEED":
      return "Wait for the staff-confirmed next step. Approval is not a signed contract or reservation.";
    case "RESERVATION_IN_PROGRESS":
      return "Staff are handling the reservation. Check messages for updates.";
    case "PAYMENT_EVIDENCE_SUBMITTED":
      return "Wait for staff to reconcile the reported payment.";
    case "PAYMENT_CONFIRMED":
      return "Wait for staff to finish the remaining checks.";
    case "COMPLETE":
    case "REJECTED":
    case "CLOSED":
    case "CANCELLED":
    case "COMPLETED":
      return "Contact the MIRAI team if you need more information.";
    default:
      return "Check the case history for the latest status.";
  }
}

function statusContext(status: string): string {
  switch (status) {
    case "SUBMITTED":
    case "AWAITING_REVIEW":
      return "In staff review";
    case "DOCUMENTS_REQUESTED":
      return "Action required";
    case "MORE_INFO_NEEDED":
      return "Response needed";
    case "PAYMENT_EVIDENCE_SUBMITTED":
      return "Payment review";
    case "COMPLETE":
    case "COMPLETED":
    case "REJECTED":
    case "CLOSED":
    case "CANCELLED":
      return "Case closed";
    default:
      return "Case active";
  }
}

export default async function BuyerDashboardPage() {
  const actor = await requireBuyerActor();
  const { buyer, currentCase, cases } = await getBuyerPortalOverview(actor.id);

  const current = currentCase;
  const documents = current?.documents ?? [];
  const requests = current?.documentRequests ?? [];
  const payments = current?.payments ?? [];
  const outstandingRequests = requests.filter((request) =>
    ["REQUESTED", "NEEDS_ACTION"].includes(request.status)
  );
  const pendingReported = payments
    .filter((payment) => payment.status === "PENDING")
    .reduce((sum, payment) => sum + payment.amountUsd, 0);
  const identityDocs = documents.filter((document) => document.type === "IDENTITY");
  const identityReviewed = identityDocs.some((document) => document.status === "APPROVED");
  const stepIndex = current ? buyerTrackerStepIndex(current.status) : -1;
  const blocked = current ? ["REJECTED", "CLOSED", "CANCELLED"].includes(current.status) : false;
  const reservationStarted =
    current &&
    [
      "RESERVATION_IN_PROGRESS",
      "PAYMENT_EVIDENCE_SUBMITTED",
      "PAYMENT_CONFIRMED",
      "COMPLETE",
      "COMPLETED",
    ].includes(current.status);

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="BUYER PORTAL"
        title="Your buyer dashboard"
        description="Follow your case, see requested documents and the next action."
      />

      {current ? (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <div className="grid gap-4 border-b border-white/10 pb-4 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start">
            <div>
              <p className="eyebrow">CURRENT CASE</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <h2 className="display text-2xl text-white">{caseStatusLabel(current.status)}</h2>
                <span className="chip border-[#C9A45C]/30 bg-[#C9A45C]/10 text-[#E7D3A8]">
                  {statusContext(current.status)}
                </span>
              </div>
              <p className="mt-1.5 max-w-2xl text-sm leading-5 text-[#9FB3C8]">
                {caseStatusDescription(current.status)}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0A1622]/70 p-3.5">
              <p className="text-xs font-semibold text-[#E7D3A8]">Next action</p>
              <p className="mt-1 text-xs leading-5 text-[#C6D3E0]">{nextAction(current.status)}</p>
            </div>
          </div>

          {current.decisionReason && (
            <div className="mt-3 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-sm leading-5 text-[#E7D3A8]">
              <span className="font-medium">Message from the team: </span>
              {current.decisionReason}
            </div>
          )}
          {current.nextStep && (
            <div className="mt-3 rounded-xl border border-[#9FD0F2]/25 bg-[#9FD0F2]/5 p-3 text-sm leading-5 text-[#C6D3E0]">
              <span className="font-medium">Staff-confirmed next step: </span>
              {current.nextStep}
            </div>
          )}

          {!blocked && (
            <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 min-[900px]:grid-cols-7" aria-label="Case progress">
              {BUYER_TRACKER_STEPS.map((step, index) => {
                const done = index < stepIndex;
                const active = index === stepIndex;
                return (
                  <li
                    key={step.key}
                    aria-current={active ? "step" : undefined}
                    className={`min-h-[68px] rounded-lg border p-2.5 ${
                      active
                        ? "border-[#C9A45C]/60 bg-[#C9A45C]/10"
                        : done
                          ? "border-[#136F48]/40 bg-[#136F48]/10"
                          : "border-white/10 bg-[#0A1622]/45"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
                      <span
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] ${
                          done ? "bg-[#136F48] text-white" : active ? "bg-[#C9A45C] text-[#07111A]" : "bg-white/10 text-[#9FB3C8]"
                        }`}
                      >
                        {done ? "✓" : index + 1}
                      </span>
                      {(done || active) && (
                        <span className={done ? "text-[#B6E3C9]" : "text-[#E7D3A8]"}>
                          {done ? "Done" : "Current"}
                        </span>
                      )}
                    </span>
                    <span className={`mt-2 block text-xs leading-4 ${active ? "text-white" : "text-[#B9C9D8]"}`}>
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-[#C9A45C]/25 bg-[#0D1D2B] p-5 sm:p-7">
          <p className="eyebrow">GET STARTED</p>
          <h2 className="display mt-1.5 text-2xl text-white">No case yet</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#9FB3C8]">
            Your account does not have a buyer case yet. Contact the MIRAI team to start one.
          </p>
          <Link href="/enquire" className="btn btn-gold mt-4">Contact the MIRAI team</Link>
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2 min-[900px]:grid-cols-4" aria-label="Account and purchase states">
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8CA3BA]">Account email verification</p>
          <span className={`chip mt-2 ${buyer.emailVerifiedAt ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]" : "text-[#E7D3A8]"}`}>
            {buyer.emailVerifiedAt ? "✓ Verified" : "Not verified"}
          </span>
          <p className="mt-1 text-xs leading-4 text-[#8CA3BA]">Confirms you control this email address.</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8CA3BA]">Identity & documents</p>
          <span className={`chip mt-2 ${identityReviewed ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]" : "text-[#E7D3A8]"}`}>
            {identityReviewed ? "Verified by staff" : "Not verified"}
          </span>
          <p className="mt-1 text-xs leading-4 text-[#8CA3BA]">Staff review is separate from email verification.</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8CA3BA]">Reservation</p>
          <span className={`chip mt-2 ${reservationStarted ? "border-[#C9A45C]/30 bg-[#C9A45C]/10 text-[#E7D3A8]" : "text-[#C6D3E0]"}`}>
            {reservationStarted ? "In progress" : "Not reserved"}
          </span>
          <p className="mt-1 text-xs leading-4 text-[#8CA3BA]">Only staff can start or confirm a reservation.</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8CA3BA]">Payments</p>
          <p className="mt-1.5 text-base font-semibold text-white">{money(current?.confirmedAmountUsd)} confirmed by staff</p>
          <p className="mt-1 text-xs leading-4 text-[#8CA3BA]">
            {pendingReported > 0 ? `${money(pendingReported)} reported, awaiting confirmation` : "Nothing awaiting confirmation"}
          </p>
        </div>
      </section>

      {current && (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">RESIDENCE OF INTEREST</p>
                <h2 className="display mt-1.5 text-xl text-white">
                  {current.residence
                    ? `${current.residence.id} · ${current.residence.bedrooms} bedrooms · ${current.residence.floorLabel}`
                    : "No residence selected"}
                </h2>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-wider text-[#8CA3BA]">Price snapshot</p>
                <p className="mt-1 font-semibold text-[#E7D3A8]">
                  {current.priceUsd !== null ? money(current.priceUsd) : "To be confirmed"}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0A1622]/70 p-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Case reference</p>
                <p className="mt-1 break-all font-mono text-xs text-[#C6D3E0]">{current.id}</p>
              </div>
              <BuyerCopyButton value={current.id} />
            </div>
            <p className="mt-3 rounded-xl border border-white/10 bg-[#0A1622]/45 p-3 text-xs leading-5 text-[#9FB3C8]">
              “Approved to proceed” is not a signed contract, confirmed reservation, received payment or legal ownership.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
              {current.status === "DRAFT" && (
                <Link href="/account/profile" className="btn btn-gold btn-sm">Complete profile & submit</Link>
              )}
              {current.status === "DOCUMENTS_REQUESTED" && (
                <Link href="/account/documents" className="btn btn-gold btn-sm">Upload requested documents</Link>
              )}
              <Link href="/account/reservations" className="btn btn-ghost btn-sm">History & messages</Link>
              <Link href="/account/documents" className="btn btn-ghost btn-sm">Documents</Link>
            </div>
          </section>

          <section className="flex flex-col rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="display text-xl text-white">Outstanding requests</h2>
              <span className="grid h-7 min-w-7 place-items-center rounded-full bg-white/10 px-2 text-xs text-[#C6D3E0]">
                {outstandingRequests.length}
              </span>
            </div>
            {outstandingRequests.length === 0 ? (
              <div className="mt-4 flex flex-1 items-center gap-3 rounded-xl border border-white/10 bg-[#0A1622]/60 p-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#136F48]/20 text-[#B6E3C9]" aria-hidden="true">✓</span>
                <p className="text-sm leading-5 text-[#9FB3C8]">
                  Nothing is requested from you right now.
                  {documents.some((document) => document.status === "PENDING_REVIEW") &&
                    " Uploaded documents are awaiting staff review."}
                </p>
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {outstandingRequests.map((request) => (
                  <li key={request.id} className="rounded-xl border border-[#C9A45C]/25 bg-[#0A1622]/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white">{request.title}</p>
                      <span className="text-xs text-[#E7D3A8]">
                        {DOCUMENT_REQUEST_STATUS_LABELS[request.status] ?? request.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">{request.reason}</p>
                    <Link href={`/account/documents#request-${request.id}`} className="mt-2 inline-block text-xs font-medium text-[#E7D3A8] hover:text-white">
                      Upload requested document
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/account/documents" className="btn btn-ghost btn-sm mt-4 w-full">Open documents</Link>
          </section>
        </div>
      )}

      {current && (current.notes.length > 0 || current.status === "MORE_INFO_NEEDED") && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <h2 className="display text-xl text-white">Messages</h2>
          <div className="mt-3 space-y-2">
            {current.notes.map((note) => (
              <div
                key={note.id}
                className={`rounded-xl border p-3 text-sm leading-5 ${
                  note.authorBuyer
                    ? "border-white/10 bg-[#0A1622]/60 text-[#C6D3E0]"
                    : "border-[#C9A45C]/25 bg-[#C9A45C]/5 text-[#E7D3A8]"
                }`}
              >
                <p className="text-xs text-[#8CA3BA]">
                  {note.authorBuyer ? "You" : note.authorUser?.name ?? "MIRAI team"} ·{" "}
                  {new Date(note.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                </p>
                <p className="mt-1 whitespace-pre-wrap">{note.body}</p>
              </div>
            ))}
          </div>
          {current.status === "MORE_INFO_NEEDED" && (
            <div className="mt-4 border-t border-white/10 pt-4">
              <CaseResponseForm caseId={current.id} />
            </div>
          )}
        </section>
      )}

      {current?.paymentEvidenceEnabled && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="display text-xl text-white">Payment evidence</h2>
            <Link href="/account/reservations#payment" className="text-xs text-[#E7D3A8] hover:text-white">
              Report a payment
            </Link>
          </div>
          <p className="mt-2 text-sm leading-5 text-[#9FB3C8]">
            Reporting a payment does not confirm it; staff confirm receipt only after reconciliation.
          </p>
          {payments.length > 0 ? (
            <ul className="mt-3 divide-y divide-white/10">
              {payments.map((payment) => (
                <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <span className="text-[#C6D3E0]">{payment.label} · {money(payment.verifiedAmountUsd ?? payment.amountUsd)}</span>
                  <span className="text-[#E7D3A8]">{PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-[#8CA3BA]">No payment evidence reported yet.</p>
          )}
        </section>
      )}

      {cases.length > 1 && (
        <p className="text-xs text-[#8CA3BA]">
          You have {cases.length} cases in total.{" "}
          <Link href="/account/reservations" className="text-[#E7D3A8] hover:text-white">View all case history</Link>.
        </p>
      )}
    </div>
  );
}
