import Link from "next/link";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { buyerProgramSummary, getProgramSettings } from "@/lib/buyer-program";
import {
  BUYER_DOCUMENT_STATUS_LABELS,
  caseStatusLabel,
  isLegacyCaseStatus,
} from "@/lib/buyer-workflow";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";
import { BuyerKycUpload } from "@/components/buyer/BuyerKycUpload";

export const dynamic = "force-dynamic";
export const metadata = { title: "KYC documents" };

function formatDate(value: Date) {
  return value.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default async function BuyerKycPage() {
  const actor = await requireBuyerPageActor();
  const [overview, settings] = await Promise.all([
    getBuyerPortalOverview(actor.id),
    getProgramSettings(),
  ]);
  const currentCase = overview.currentCase;
  const program = buyerProgramSummary(settings);
  const kycDocuments = currentCase?.documents.filter((document) => document.type === "KYC") ?? [];

  let canUpload = false;
  let canSkip = false;
  let blockedReason: string | null = null;

  if (!currentCase) {
    blockedReason = "No active application was found. Contact the MIRAI team for help.";
  } else if (isLegacyCaseStatus(currentCase.status)) {
    blockedReason =
      "This application uses MIRAI's earlier process. Contact the MIRAI team through the contact page for help.";
  } else if (!currentCase.legalAcceptedAt) {
    blockedReason = "Read and confirm the legal documents first. The KYC step opens after the legal-read stage.";
  } else if (currentCase.status === "REGISTERED" || currentCase.status === "PLEDGE_CREATED") {
    blockedReason = "Confirm the legal documents first. The KYC step opens after the legal-read stage.";
  } else if (currentCase.status === "APPROVED" || currentCase.status === "PAYMENT_SENT" || currentCase.status === "COMPLETE") {
    blockedReason =
      "Your commitment is approved and locked. KYC documents can no longer be changed online; contact the MIRAI team if staff need anything.";
  } else if (["LEGAL_READ", "KYC_COMPLETED", "AWAITING_REVIEW", "CHANGES_REQUESTED"].includes(currentCase.status)) {
    canUpload = true;
    canSkip = currentCase.status === "LEGAL_READ" && !currentCase.kycCompletedAt;
  }

  const kycState = !currentCase
    ? "No application"
    : currentCase.kycSkippedAt
      ? `Skipped on ${formatDate(currentCase.kycSkippedAt)}`
      : currentCase.kycCompletedAt
        ? `Uploaded on ${formatDate(currentCase.kycCompletedAt)}`
        : "Not started";

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="STAGE 4 OF 9 · KYC"
        title="KYC documents"
        description="Upload a government-issued identity document for verification, or skip KYC and sign your reservation agreement."
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Application status</p>
          <p className="mt-1 text-sm font-medium text-white">
            {currentCase ? caseStatusLabel(currentCase.status) : "No application"}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">KYC step</p>
          <p className="mt-1 text-sm font-medium text-white">{kycState}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">KYC before approval</p>
          <p className="mt-1 text-sm font-medium text-white">
            {program.kycRequiredBeforeApproval ? "Required by MIRAI staff" : "Optional at approval"}
          </p>
        </div>
      </section>

      {currentCase?.status === "LEGAL_READ" && (
        <p className="rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
          Skipping KYC lets you sign your reservation agreement now.{" "}
          {program.kycRequiredBeforeApproval
            ? "MIRAI staff currently require an approved KYC document before approval, so you will need to upload it before staff can approve your commitment."
            : "MIRAI staff currently allow approval without KYC, but you can still upload a document at any time before completion."}
        </p>
      )}

      <BuyerKycUpload
        canUpload={canUpload}
        canSkip={Boolean(canSkip)}
        kycRequiredBeforeApproval={program.kycRequiredBeforeApproval}
        blockedReason={blockedReason}
      />

      {currentCase && currentCase.kycCompletedAt && ["KYC_COMPLETED", "CHANGES_REQUESTED"].includes(currentCase.status) && (
        <div className="rounded-2xl border border-[#136F48]/40 bg-[#136F48]/10 p-4">
          <p className="text-sm leading-6 text-[#B6E3C9]">
            The KYC step is complete. Next: review and sign your reservation agreement on screen.
          </p>
          <Link href="/account/agreement" className="btn btn-gold mt-3">
            Go to reservation agreement
          </Link>
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
        <p className="eyebrow">UPLOADED KYC DOCUMENTS</p>
        <h2 className="mt-1 font-sans text-xl font-semibold tracking-tight text-white">Your KYC uploads</h2>
        {kycDocuments.length === 0 ? (
          <p className="mt-3 text-sm leading-6 text-[#9FB3C8]">
            {currentCase?.kycSkippedAt
              ? "You skipped KYC. You can upload a document above if the upload form is available."
              : "No KYC document uploaded yet."}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {kycDocuments.map((document) => (
              <li key={document.id} className="rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{document.title}</p>
                    <p className="mt-0.5 break-all text-xs text-[#8CA3BA]">
                      {document.originalName} · {formatDate(document.createdAt)}
                    </p>
                    {document.reviewNote && (
                      <p className="mt-2 rounded-lg border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-2 text-xs leading-5 text-[#E7D3A8]">
                        Staff note: {document.reviewNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`chip border ${
                        document.status === "APPROVED"
                          ? "border-[#136F48]/40 bg-[#136F48]/10 text-[#B6E3C9]"
                          : document.status === "NEEDS_ACTION" || document.status === "REJECTED"
                            ? "border-[#FF6B6B]/30 bg-[#FF6B6B]/5 text-[#FFB4B4]"
                            : "border-white/15 text-[#E7D3A8]"
                      }`}
                    >
                      {BUYER_DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                    </span>
                    <a className="btn btn-ghost btn-sm" href={`/api/account/documents/${document.id}/download`}>
                      Download
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs leading-5 text-[#8CA3BA]">
          Uploading a file does not by itself prove identity; MIRAI staff review each KYC document. Never upload another
          person&apos;s identity document.
        </p>
      </section>
    </div>
  );
}
