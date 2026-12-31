import Link from "next/link";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { formatUsd } from "@/lib/buyer-program";
import {
  PAYMENT_STATUS_LABELS,
  caseStatusLabel,
  isLegacyCaseStatus,
} from "@/lib/buyer-workflow";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Application history" };

function formatDate(value: Date) {
  return value.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default async function BuyerReservationsPage() {
  const actor = await requireBuyerPageActor();
  const { cases } = await getBuyerPortalOverview(actor.id);

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="APPLICATION HISTORY"
        title="Application history"
        description="Every status change, staff message and reported payment on your commitment applications, newest first."
      />

      {cases.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 text-sm leading-6 text-[#9FB3C8]">
          No application history yet. Return to{" "}
          <Link href="/account" className="text-[#E7D3A8] hover:text-white">
            My commitment
          </Link>
          .
        </p>
      ) : (
        <div className="space-y-4">
          {cases.map((buyerCase) => {
            const legacy = isLegacyCaseStatus(buyerCase.status);
            return (
              <section key={buyerCase.id} className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="min-w-0">
                    <p className="eyebrow">APPLICATION</p>
                    <p className="mt-1 break-all font-mono text-xs text-[#E7D3A8]">{buyerCase.id}</p>
                    <p className="mt-1 text-sm font-medium text-white">
                      {caseStatusLabel(buyerCase.status)}
                      {legacy ? " · earlier process" : ""}
                    </p>
                    <p className="mt-1 text-xs text-[#8CA3BA]">
                      {buyerCase.residence
                        ? `${buyerCase.residence.id} · ${buyerCase.residence.bedrooms} bed · ${buyerCase.residence.floorLabel}`
                        : "No residence selected"}{" "}
                      · {formatUsd(buyerCase.priceUsd)} · initiated {formatDate(buyerCase.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Confirmed paid</p>
                    <p className="mt-1 text-sm font-medium text-white">{formatUsd(buyerCase.confirmedAmountUsd)}</p>
                  </div>
                </div>

                {legacy && (
                  <p className="mt-3 rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
                    This application was created under MIRAI&apos;s earlier process. Contact the MIRAI team for help with
                    any next step.
                  </p>
                )}

                <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Status timeline</p>
                    {buyerCase.statusHistory.length === 0 ? (
                      <p className="mt-2 text-xs text-[#8CA3BA]">No status changes recorded yet.</p>
                    ) : (
                      <ol className="mt-2 space-y-2">
                        {[...buyerCase.statusHistory].reverse().map((entry) => (
                          <li key={entry.id} className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3">
                            <p className="text-sm text-white">
                              {entry.fromStatus ? `${caseStatusLabel(entry.fromStatus)} → ` : ""}
                              {caseStatusLabel(entry.toStatus)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8CA3BA]">
                              {formatDate(entry.createdAt)} ·{" "}
                              {entry.changedByBuyer ? "You" : (entry.changedByUser?.name ?? "MIRAI system")}
                            </p>
                            {entry.reason && (
                              <p className="mt-1 text-xs leading-5 text-[#C6D3E0]">{entry.reason}</p>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Reported payments</p>
                      {buyerCase.payments.length === 0 ? (
                        <p className="mt-2 text-xs text-[#8CA3BA]">No payments reported yet.</p>
                      ) : (
                        <ul className="mt-2 space-y-2">
                          {buyerCase.payments.map((payment) => (
                            <li key={payment.id} className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm text-white">
                                    {payment.label} · {formatUsd(payment.amountUsd)}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#8CA3BA]">
                                    Reported {payment.reportedAt ? formatDate(payment.reportedAt) : "-"}
                                    {payment.verifiedAt ? ` · Reviewed ${formatDate(payment.verifiedAt)}` : ""}
                                  </p>
                                  {payment.verifiedAmountUsd !== null && (
                                    <p className="mt-0.5 text-[11px] text-[#B6E3C9]">
                                      Confirmed amount {formatUsd(payment.verifiedAmountUsd)}
                                    </p>
                                  )}
                                  {payment.reviewNote && (
                                    <p className="mt-1 text-xs leading-5 text-[#E7D3A8]">{payment.reviewNote}</p>
                                  )}
                                </div>
                                <span className="chip border border-white/15 text-[#C6D3E0]">
                                  {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Messages from MIRAI staff</p>
                      {buyerCase.notes.length === 0 ? (
                        <p className="mt-2 text-xs text-[#8CA3BA]">No messages yet.</p>
                      ) : (
                        <ul className="mt-2 space-y-2">
                          {[...buyerCase.notes].reverse().map((note) => (
                            <li key={note.id} className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3">
                              <p className="whitespace-pre-wrap text-sm leading-6 text-[#C6D3E0]">{note.body}</p>
                              <p className="mt-1 text-[11px] text-[#8CA3BA]">
                                {note.authorUser?.name ?? "MIRAI team"} · {formatDate(note.createdAt)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
