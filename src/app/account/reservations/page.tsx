import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import {
  caseStatusLabel,
  isTerminalCaseStatus,
  PAYMENT_STATUS_LABELS,
} from "@/lib/buyer-workflow";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { CancelReservationButton } from "@/components/buyer/CancelReservationButton";
import { CaseResponseForm } from "@/components/buyer/CaseResponseForm";
import { PaymentEvidenceForm } from "@/components/buyer/PaymentEvidenceForm";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Case history and messages" };

function money(amount: number | null | undefined) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount ?? 0);
}

const PAYMENT_EVIDENCE_STATUSES = [
  "APPROVED_TO_PROCEED",
  "RESERVATION_IN_PROGRESS",
  "PAYMENT_EVIDENCE_SUBMITTED",
  "APPROVED",
  "PAYMENT_IN_PROGRESS",
];

export default async function BuyerReservationsPage() {
  const actor = await requireBuyerActor();
  const { cases } = await getBuyerPortalOverview(actor.id);

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="BUYER PORTAL"
        title="History & messages"
        description="Review case updates, staff messages and payment evidence."
      />

      {cases.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 text-sm text-[#9FB3C8]">
          You do not have a buyer case yet. <Link href="/enquire" className="text-[#E7D3A8] hover:text-white">Contact the MIRAI team</Link>.
        </div>
      ) : (
        cases.map((buyerCase) => {
          const terminal = isTerminalCaseStatus(buyerCase.status);
          const pendingPayments = buyerCase.payments.filter((payment) => payment.status === "PENDING");
          const receiptDocuments = buyerCase.documents
            .filter((document) => ["PAYMENT_RECEIPT", "OTHER"].includes(document.type))
            .map((document) => ({ id: document.id, title: document.title, originalName: document.originalName }));
          const canSubmitEvidence =
            buyerCase.paymentEvidenceEnabled &&
            PAYMENT_EVIDENCE_STATUSES.includes(buyerCase.status) &&
            !terminal;
          const canCancelLegacy = ["REQUESTED", "UNDER_REVIEW"].includes(buyerCase.status) && !buyerCase.documents.length;
          const canShowRespond = !terminal;

          return (
            <article key={buyerCase.id} className="space-y-4">
              {buyerCase.status === "MORE_INFO_NEEDED" && !terminal && (
                <div className="mt-4 rounded-xl border border-[#C9A45C]/30 bg-[#0A1622]/60 p-4">
                  <p className="text-sm font-medium text-white">Staff need more information</p>
                  <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">
                    Read the message below, then reply. Your reply moves the case back to Submitted for review.
                  </p>
                </div>
              )}

              <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <h2 className="font-sans text-base font-semibold tracking-tight text-white">Messages with MIRAI</h2>
                      <p className="mt-1 font-mono text-[10px] text-[#8CA3BA]">
                        Case {buyerCase.id.slice(-12)}
                        {buyerCase.residence ? ` · ${buyerCase.residence.id}` : ""}
                      </p>
                    </div>
                    <span className="chip border-[#C9A45C]/25 bg-[#C9A45C]/10 text-[#E7D3A8]">
                      {caseStatusLabel(buyerCase.status)}
                    </span>
                  </div>
                  {buyerCase.decisionReason && (
                    <p className="mt-3 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
                      <span className="font-semibold">MIRAI team: </span>{buyerCase.decisionReason}
                    </p>
                  )}
                  {buyerCase.nextStep && (
                    <p className="mt-2 rounded-xl border border-[#9FD0F2]/25 bg-[#9FD0F2]/5 p-3 text-xs leading-5 text-[#C6D3E0]">
                      <span className="font-semibold">Next step: </span>{buyerCase.nextStep}
                    </p>
                  )}
                  {buyerCase.notes.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {buyerCase.notes.map((note) => (
                        <div
                          key={note.id}
                          className={`rounded-xl border p-3 text-sm leading-5 ${
                            note.authorBuyer
                              ? "border-white/10 bg-[#0D1D2B] text-[#C6D3E0]"
                              : "border-[#C9A45C]/25 bg-[#C9A45C]/5 text-[#E7D3A8]"
                          }`}
                        >
                          <div className="flex flex-wrap justify-between gap-2 text-[10px] text-[#8CA3BA]">
                            <span>{note.authorBuyer ? "You" : note.authorUser?.name ?? "MIRAI team"}</span>
                            <time dateTime={note.createdAt.toISOString()}>
                              {new Date(note.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                            </time>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap">{note.body}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-xl border border-white/10 bg-[#0D1D2B] p-3 text-sm text-[#9FB3C8]">
                      No messages yet.
                    </p>
                  )}
                  {canShowRespond && (
                    <div className="mt-3 border-t border-white/10 pt-3">
                      <CaseResponseForm caseId={buyerCase.id} />
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
                  <h2 className="font-sans text-base font-semibold tracking-tight text-white">Case history</h2>
                  {buyerCase.statusHistory.length ? (
                    <ol className="mt-3 space-y-3 border-l border-white/10 pl-4">
                      {buyerCase.statusHistory.map((entry) => (
                        <li key={entry.id} className="relative text-xs leading-5 text-[#B9C9D8]">
                          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border border-[#C9A45C] bg-[#0D1D2B]" />
                          <span className="font-semibold text-white">
                            {entry.fromStatus ? `${caseStatusLabel(entry.fromStatus)} → ` : ""}
                            {caseStatusLabel(entry.toStatus)}
                          </span>
                          <time className="mt-0.5 block text-[10px] text-[#8CA3BA]" dateTime={entry.createdAt.toISOString()}>
                            {new Date(entry.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                            {entry.changedByUser ? ` · ${entry.changedByUser.name}` : entry.changedByBuyer ? " · You" : ""}
                          </time>
                          {entry.reason && <p className="mt-1 text-[#9FB3C8]">{entry.reason}</p>}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-3 text-xs text-[#8CA3BA]">No status changes recorded yet.</p>
                  )}
                </section>
              </div>

              {(buyerCase.payments.length > 0 || buyerCase.paymentEvidenceEnabled) && (
              <section className="mt-4 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5" id="payment">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Payments & evidence</h3>
                  {buyerCase.paymentEvidenceEnabled ? (
                    <span className="text-xs text-[#E7D3A8]">Payment evidence requested by staff</span>
                  ) : (
                    <span className="text-xs text-[#8CA3BA]">Payment evidence not requested yet</span>
                  )}
                </div>
                {buyerCase.payments.length > 0 ? (
                  <ul className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10">
                    {buyerCase.payments.map((payment) => (
                      <li key={payment.id} className="px-4 py-3 text-sm">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="text-[#C6D3E0]">
                            {payment.label} · {money(payment.verifiedAmountUsd ?? payment.amountUsd)}
                            {payment.receiptReference ? ` · Ref ${payment.receiptReference}` : ""}
                          </span>
                          <span className="text-[#E7D3A8]">{PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}</span>
                        </div>
                        {payment.evidenceDocument && (
                          <p className="mt-1 text-xs text-[#8CA3BA]">
                            Receipt: {payment.evidenceDocument.title} ({payment.evidenceDocument.originalName ?? "file"})
                          </p>
                        )}
                        {payment.reviewNote && <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">Staff note: {payment.reviewNote}</p>}
                        {payment.verifiedAt && payment.verifiedBy && (
                          <p className="mt-1 text-xs text-[#8CA3BA]">
                            Reviewed by {payment.verifiedBy.name} on{" "}
                            {new Date(payment.verifiedAt).toLocaleDateString("en-US", { dateStyle: "medium" })}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs leading-5 text-[#8CA3BA]">
                    No payments recorded. Do not send funds based only on this portal; contact MIRAI staff for verified payment instructions.
                  </p>
                )}
                {pendingPayments.length > 0 && (
                  <p className="mt-2 text-xs leading-5 text-[#E7D3A8]">
                    {pendingPayments.length} reported payment{pendingPayments.length === 1 ? "" : "s"} awaiting staff confirmation.
                  </p>
                )}
                {canSubmitEvidence && (
                  <PaymentEvidenceForm caseId={buyerCase.id} documents={receiptDocuments} />
                )}
                {buyerCase.paymentEvidenceEnabled && !canSubmitEvidence && !terminal && (
                  <p className="mt-2 text-xs leading-5 text-[#8CA3BA]">
                    Payment evidence can be submitted after staff reach the approved-to-proceed step.
                  </p>
                )}
              </section>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
                <Link href="/account/documents" className="btn btn-ghost">Documents & requests</Link>
                <Link href="/account/profile" className="btn btn-ghost">Profile & residence</Link>
                {canCancelLegacy && <CancelReservationButton id={buyerCase.id} />}
              </div>
              <p className="mt-4 text-xs leading-5 text-[#8CA3BA]">
                This portal does not process payments, sign documents or transfer ownership. Staff mark each separate
                state only after their checks.
              </p>
            </article>
          );
        })
      )}
    </div>
  );
}
