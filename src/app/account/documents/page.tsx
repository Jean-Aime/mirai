import Link from "next/link";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import {
  getBuyerPortalOverview,
  listActiveLegalDocuments,
  type CommitmentLetterSnapshot,
} from "@/lib/services/buyer-portal";
import { buyerProgramSummary, formatUsd, getProgramSettings } from "@/lib/buyer-program";
import {
  BUYER_DOCUMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  caseStatusLabel,
} from "@/lib/buyer-workflow";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";
import {
  BuyerCommitmentLetter,
  type LetterDefaults,
} from "@/components/buyer/BuyerCommitmentLetter";
import { BuyerPaymentProofUpload } from "@/components/buyer/BuyerPaymentProofUpload";
import { BuyerFinalDocuments } from "@/components/buyer/BuyerFinalDocuments";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents" };

function formatDate(value: Date | null | undefined) {
  if (!value) return "-";
  return value.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readSnapshot(value: unknown): CommitmentLetterSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snapshot = value as Partial<CommitmentLetterSnapshot>;
  if (!snapshot.bank || !snapshot.investor || typeof snapshot.reference !== "string") return null;
  return snapshot as CommitmentLetterSnapshot;
}

type PaymentRow = {
  id: string;
  label: string;
  amountUsd: number;
  status: string;
  receiptReference: string | null;
  paidAt: Date | null;
  reviewNote: string | null;
  reportedAt: Date | null;
  verifiedAt: Date | null;
  verifiedAmountUsd: number | null;
};

function PaymentHistory({ payments }: { payments: PaymentRow[] }) {
  if (payments.length === 0) return null;
  return (
    <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
      <p className="eyebrow">PAYMENT RECORDS</p>
      <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Reported payments</h2>
      <ul className="mt-3 space-y-2">
        {payments.map((payment) => (
          <li key={payment.id} className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-white">
                  {payment.label} · {formatUsd(payment.amountUsd)}
                </p>
                <p className="mt-0.5 text-xs text-[#8CA3BA]">
                  Reported {formatDate(payment.reportedAt ?? undefined)}
                  {payment.paidAt ? ` · Payment date ${formatDate(payment.paidAt)}` : ""}
                  {payment.receiptReference ? ` · Reference ${payment.receiptReference}` : ""}
                  {payment.verifiedAt ? ` · Reviewed ${formatDate(payment.verifiedAt)}` : ""}
                </p>
                {payment.verifiedAmountUsd !== null && (
                  <p className="mt-0.5 text-xs text-[#B6E3C9]">Confirmed amount: {formatUsd(payment.verifiedAmountUsd)}</p>
                )}
                {payment.reviewNote && (
                  <p className="mt-1.5 text-xs leading-5 text-[#E7D3A8]">Staff note: {payment.reviewNote}</p>
                )}
              </div>
              <span
                className={`chip border ${
                  payment.status === "CONFIRMED"
                    ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]"
                    : payment.status === "REJECTED" || payment.status === "CHANGES_REQUESTED"
                      ? "border-[#FF6B6B]/30 bg-[#FF6B6B]/5 text-[#FFB4B4]"
                      : "border-white/15 text-[#E7D3A8]"
                }`}
              >
                {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function BuyerDocumentsPage() {
  const actor = await requireBuyerPageActor();
  const [overview, settings, legalDocuments] = await Promise.all([
    getBuyerPortalOverview(actor.id),
    getProgramSettings(),
    listActiveLegalDocuments(),
  ]);
  const { buyer, currentCase } = overview;

  if (!currentCase) {
    return (
      <div className="space-y-5">
        <BuyerPageHeader
          eyebrow="DOCUMENTS"
          title="Documents"
          description="Your commitment letter, wire instructions, payment proof and final documents."
        />
        <p className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 text-sm leading-6 text-[#9FB3C8]">
          No active application was found. Contact the MIRAI team for help.
        </p>
      </div>
    );
  }

  const status = currentCase.status;
  const label = caseStatusLabel(status);
  const program = buyerProgramSummary(settings);
  const snapshot = readSnapshot(currentCase.commitmentLetter);
  const hasLetter = Boolean(
    snapshot && currentCase.commitmentLetterGeneratedAt && currentCase.commitmentLetterReference
  );
  const latestLetterDoc =
    currentCase.documents
      .filter((document) => document.type === "COMMITMENT_LETTER" && document.status === "AVAILABLE")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
  const finalDocuments = currentCase.documents
    .filter((document) => document.isFinal)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((document) => ({
      id: document.id,
      title: document.title,
      fileName: document.originalName ?? "final-document.pdf",
      sha256: document.sha256,
      issuedAt: document.createdAt.toISOString(),
    }));
  const signedPreviewDocuments = currentCase.documents
    .filter((document) => !document.isFinal && document.type !== "KYC" && document.type !== "PAYMENT_PROOF")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  const nameParts = buyer.name.trim().split(/\s+/);
  const letterDefaults: LetterDefaults = {
    firstName: buyer.firstName ?? nameParts[0] ?? "",
    lastName: buyer.lastName ?? nameParts.slice(1).join(" ") ?? "",
    nationality: buyer.country ?? "",
    amountLabel: formatUsd(currentCase.priceUsd),
    reference: hasLetter ? currentCase.commitmentLetterReference : null,
    wire:
      snapshot && hasLetter
        ? {
            beneficiaryName: snapshot.bank.beneficiaryName || "[BENEFICIARY TO BE CONFIRMED]",
            bankName: snapshot.bank.bankName || "[BANK TO BE CONFIRMED]",
            accountNumber: snapshot.bank.accountNumber || "[ACCOUNT NUMBER / IBAN TO BE CONFIRMED]",
            swiftCode: snapshot.bank.swiftCode || "[SWIFT / BIC TO BE CONFIRMED]",
            routingNumber: snapshot.bank.routingNumber ?? "",
            referenceMemo: snapshot.bank.referenceMemo,
            draft: Boolean(snapshot.draft),
          }
        : null,
  };

  const paymentRows: PaymentRow[] = currentCase.payments.map((payment) => ({
    id: payment.id,
    label: payment.label,
    amountUsd: payment.amountUsd,
    status: payment.status,
    receiptReference: payment.receiptReference,
    paidAt: payment.paidAt,
    reviewNote: payment.reviewNote,
    reportedAt: payment.reportedAt,
    verifiedAt: payment.verifiedAt,
    verifiedAmountUsd: payment.verifiedAmountUsd,
  }));

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="STAGES 8–9 OF 9 · PAYMENT & DOCUMENTS"
        title="Documents"
        description="After approval: generate your commitment letter for your bank, view wire instructions, upload payment proof and download your final password-protected documents."
      />

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Application status</p>
          <p className="mt-1 text-sm font-medium text-white">{label}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Committed amount (USD)</p>
          <p className="mt-1 text-sm font-medium text-white">{formatUsd(currentCase.priceUsd)}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Commitment ID</p>
          <p className="mt-1 break-all font-mono text-xs text-[#C6D3E0]">{currentCase.id}</p>
        </div>
        <Link href="/account" className="btn btn-ghost btn-sm">
          My commitment
        </Link>
      </section>

      {!["APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(status) && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
          <p className="eyebrow">PAYMENT CONFIRMATION</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">
            Available after your commitment is approved
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
            Your current status is {label}. When MIRAI staff approve your signed reservation agreement, this page lets
            you request an email verification code, complete the commitment-letter form, generate the PDF for your bank,
            view the wire instructions, upload payment proof, and finally download your password-protected documents.
          </p>
          <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
            Nothing to pay yet at this stage. Do not send any wire transfer before your commitment is approved and your
            own generated commitment letter shows the designated account.
          </p>
          <Link href="/account" className="btn btn-gold mt-3">
            View next step on My commitment
          </Link>
        </section>
      )}

      {status === "APPROVED" && (
        <>
          <section className="step-banner surface-dark p-5 sm:p-6">
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#B99A62]/20 blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#E3C98F]" style={{ color: "#E3C98F" }}>STEP 8 OF 9 · SEND THE WIRE</p>
                <h2 className="display mt-2 text-[28px] leading-tight text-white sm:text-[32px]" style={{ color: "#F8F7F3" }}>Complete your wire payment</h2>
                <p className="mt-2 text-sm leading-6 text-white/80" style={{ color: "rgba(248,247,243,0.82)" }}>
                  Your commitment is approved and locked, and your residence is reserved. First generate your personal
                  commitment letter, then send the exact committed amount to the designated account printed in it.
                  Finally, upload your bank receipt for staff verification.
                </p>
              </div>
              <div className="rounded-xl border border-[#FFFFFF]/15 bg-[#FFFFFF]/[0.07] px-4 py-3" style={{ borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.07)" }}>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em]" style={{ color: "rgba(248,247,243,0.65)" }}>Locked amount</p>
                <p className="mt-1 font-mono text-base font-semibold" style={{ color: "#F8F7F3" }}>{formatUsd(currentCase.priceUsd)}</p>
              </div>
            </div>
            <div className="relative mt-4 flex flex-wrap gap-2">
              {[
                `1 · Commitment letter ${hasLetter ? "ready" : "pending"}`,
                "2 · Send the wire",
                "3 · Upload payment proof",
              ].map((label, index) => (
                <span
                  key={label}
                  className="inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold"
                  style={{
                    borderColor: index === 0 && hasLetter ? "rgba(155,211,183,0.5)" : "rgba(255,255,255,0.18)",
                    backgroundColor: index === 0 && hasLetter ? "rgba(155,211,183,0.14)" : "rgba(255,255,255,0.06)",
                    color: index === 0 && hasLetter ? "#B7E4CE" : "rgba(248,247,243,0.82)",
                  }}
                >
                  {label}
                </span>
              ))}
            </div>
          </section>
          <div className="grid items-stretch gap-5 lg:grid-cols-2">
            <BuyerCommitmentLetter
              defaults={letterDefaults}
              readyForLetter={program.readyForLetter || !program.legalReviewComplete}
              letterMissing={program.letterMissing}
              draftProgram={program.draft}
            />
            <BuyerPaymentProofUpload
              disabled={!currentCase.commitmentLetterGeneratedAt || !hasLetter}
              disabledReason="Generate your commitment letter and check the designated account in it before uploading payment proof."
              expectedAmountUsd={currentCase.priceUsd}
              notice={
                hasLetter && snapshot?.draft && !program.readyForLetter
                  ? "Your DRAFT letter shows placeholders for the missing company signatory or bank details. Do not send money to placeholder details. For a local test, you can still upload a sample payment proof."
                  : null
              }
            />
          </div>
          <PaymentHistory payments={paymentRows} />
        </>
      )}

      {status === "PAYMENT_SENT" && (
        <>
          <section className="rounded-2xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-4">
            <p className="eyebrow">STAGE 8 · PAYMENT SENT</p>
            <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Awaiting staff confirmation</h2>
            <p className="mt-2 text-sm leading-6 text-[#E7D3A8]">
              Your payment proof was uploaded on {formatDate(currentCase.paymentProofUploadedAt)}. MIRAI staff will
              re-check your receipt and complete your commitment. If the proof needs action, staff will send it back
              with a note and you can upload a new proof here.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {hasLetter && (
                <a href="/api/account/pledge/commitment-letter" className="btn btn-gold btn-sm">
                  Download commitment letter
                </a>
              )}
              <Link href="/account/agreement" className="btn btn-ghost btn-sm">
                View signed agreement
              </Link>
            </div>
          </section>
          {snapshot && hasLetter && (
            <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
              <p className="eyebrow">WIRE REFERENCE</p>
              <dl className="mt-2 grid gap-3 sm:grid-cols-2">
                {[
                  ["Reference to quote to MIRAI", snapshot.reference],
                  ["Payment reference / memo", snapshot.bank.referenceMemo],
                  ["Beneficiary name", snapshot.bank.beneficiaryName],
                  ["Bank name", snapshot.bank.bankName],
                  ["Account number / IBAN", snapshot.bank.accountNumber],
                  ["SWIFT / BIC", snapshot.bank.swiftCode],
                  ["Expected funding date", snapshot.expectedFundingDate],
                  ["Committed amount", formatUsd(snapshot.committedAmountUsd)],
                ].map(([key, value]) => (
                  <div key={key} className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">{key}</dt>
                    <dd className="mt-1 break-words font-mono text-sm text-white">{value}</dd>
                  </div>
                ))}
              </dl>
              {snapshot.draft && (
                <p className="mt-3 rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
                  DRAFT: the commitment letter was generated before MIRAI staff recorded legal review as complete and
                  must not be presented to a bank until staff confirm the final company and bank details.
                </p>
              )}
            </section>
          )}
          <PaymentHistory payments={paymentRows} />
        </>
      )}

      {status === "COMPLETE" && (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#136F48]/50 bg-[#136F48]/10 p-4">
            <span className="rounded-full border border-[#136F48]/60 bg-[#136F48]/25 px-3 py-1 text-xs font-bold tracking-[0.18em] text-[#B6E3C9]">
              PAID
            </span>
            <p className="text-sm font-medium text-white">Stage 9 COMPLETE — locked pledge is complete</p>
          </div>
          {program.draft && (
            <p className="rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
              DRAFT: legal review is not marked complete. Your final documents carry the DRAFT marking and placeholder
              warnings. Have them reviewed by a qualified lawyer and confirmed by MIRAI before relying on them for any
              legal purpose.
            </p>
          )}
          <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
            <p className="eyebrow">STAGE 9 · SIGNED DOCUMENTS</p>
            <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Final documents</h2>
            <p className="mt-1 text-sm leading-6 text-[#9FB3C8]">
              These are your paid and signed documents. They are password-protected with your Buyer ID. Save your own
              copies offline as well as in the dashboard.
            </p>
            <div className="mt-4">
              <BuyerFinalDocuments documents={finalDocuments} buyerCode={buyer.buyerCode} />
            </div>
          </section>
          {hasLetter && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Commitment letter</p>
                <p className="mt-1 break-all text-sm text-white">
                  Reference {currentCase.commitmentLetterReference} · generated {formatDate(currentCase.commitmentLetterGeneratedAt)}
                </p>
                <p className="mt-1 text-xs text-[#8CA3BA]">The commitment letter is not password-protected; keep it private and share it only with your bank.</p>
              </div>
              <a href="/api/account/pledge/commitment-letter" className="btn btn-ghost btn-sm">
                Download commitment letter
              </a>
            </section>
          )}
          <PaymentHistory payments={paymentRows} />
        </>
      )}

      {signedPreviewDocuments.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <p className="eyebrow">REVIEW RECORDS</p>
          <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Agreement and letter copies</h2>
          <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">
            Earlier signed previews, payment proof and generated letters are kept for transparency. The password-protected
            final documents are listed above.
          </p>
          <ul className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10">
            {signedPreviewDocuments.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{document.title}</p>
                  <p className="mt-0.5 break-all text-xs text-[#8CA3BA]">
                    {document.originalName ?? document.type} · {formatDate(document.createdAt)}
                    {document.sizeBytes ? ` · ${formatBytes(document.sizeBytes)}` : ""}
                  </p>
                  {document.reviewNote && document.status === "NEEDS_ACTION" && (
                    <p className="mt-1 text-xs text-[#FFB4B4]">{document.reviewNote}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip border border-white/15 text-[#C6D3E0]">
                    {BUYER_DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                  </span>
                  <a className="btn btn-ghost btn-sm" href={`/api/account/documents/${document.id}/download`}>
                    Download
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <p className="eyebrow">LEGAL DOCUMENTS</p>
        <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Company legal documents</h2>
        {legalDocuments.length === 0 ? (
          <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">No legal documents are published yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {legalDocuments.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0A1622]/60 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{document.title}</p>
                  {document.description && <p className="mt-0.5 text-xs leading-5 text-[#9FB3C8]">{document.description}</p>}
                  <p className="mt-0.5 break-all text-xs text-[#8CA3BA]">
                    {document.originalName} · PDF · {formatBytes(document.sizeBytes)}
                  </p>
                </div>
                <a className="btn btn-ghost btn-sm" href={`/api/account/legal-documents/${document.id}/download`}>
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs leading-5 text-[#8CA3BA]">
          The commitment letter is not password-protected. The final agreement PDFs are encrypted; open them with your
          PDF reader using your Buyer ID as the password. You can copy your Buyer ID on My commitment.
        </p>
      </section>
    </div>
  );
}
