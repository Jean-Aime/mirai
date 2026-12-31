import Link from "next/link";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import {
  getActiveAgreementTemplateForBuyer,
  getBuyerPortalOverview,
  getLegalAcknowledgementState,
} from "@/lib/services/buyer-portal";
import { formatUsd, getProgramReadiness, getProgramSettings, renderAgreementText } from "@/lib/buyer-program";
import { AGREEMENT_STATUS_LABELS, caseStatusLabel, isLegacyCaseStatus } from "@/lib/buyer-workflow";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";
import { BuyerAgreementSigner } from "@/components/buyer/BuyerAgreementSigner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reservation agreement" };

function formatDate(value: Date) {
  return value.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default async function BuyerAgreementPage() {
  const actor = await requireBuyerPageActor();
  const [overview, settings, template, legalState] = await Promise.all([
    getBuyerPortalOverview(actor.id),
    getProgramSettings(),
    getActiveAgreementTemplateForBuyer(),
    getLegalAcknowledgementState(actor.id),
  ]);
  const { buyer, currentCase } = overview;

  if (!currentCase) {
    return (
      <div className="space-y-5">
        <BuyerPageHeader
          eyebrow="STAGE 5 OF 9 · RESERVATION AGREEMENT"
          title="Reservation agreement"
          description="Review and sign your MIRAI reservation agreement on screen."
        />
        <p className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 text-sm text-[#9FB3C8]">
          No active application was found. Contact the MIRAI team for help.
        </p>
      </div>
    );
  }

  const status = currentCase.status;
  const label = caseStatusLabel(status);
  const readiness = getProgramReadiness(settings);
  const signed = Boolean(currentCase.agreementSignedAt && currentCase.agreementSnapshot);
  const hasKyc = Boolean(currentCase.kycCompletedAt);
  const legacy = isLegacyCaseStatus(status);
  const signStatus = status === "KYC_COMPLETED" || status === "CHANGES_REQUESTED";
  const canSign =
    !legacy &&
    signStatus &&
    hasKyc &&
    Boolean(currentCase.legalAcceptedAt) &&
    !legalState.requiresReack &&
    readiness.readyForAgreement &&
    Boolean(currentCase.residenceId && currentCase.residence) &&
    currentCase.priceUsd !== null;

  let blockedReason: string | null = null;
  if (legacy) {
    blockedReason = "This application uses MIRAI's earlier process. Contact the MIRAI team for help.";
  } else if (!currentCase.legalAcceptedAt) {
    blockedReason = "Confirm the legal documents first. Signing opens after the legal-read stage.";
  } else if (legalState.requiresReack) {
    blockedReason =
      "MIRAI published updated legal documents. Read and confirm the current legal documents on the Legal documents page before signing.";
  } else if (!hasKyc) {
    blockedReason = "Upload a KYC document or skip KYC before signing the reservation agreement.";
  } else if (status === "AWAITING_REVIEW") {
    blockedReason =
      "Your signed agreement is with MIRAI staff for review. You will be emailed if staff request changes or approve your commitment.";
  } else if (status === "APPROVED" || status === "PAYMENT_SENT" || status === "COMPLETE") {
    blockedReason =
      status === "COMPLETE"
        ? "Your commitment is complete. Download your final password-protected agreements on the Documents page."
        : "Your commitment is approved and locked. Your signed agreement is recorded; download it from Documents.";
  } else if (!readiness.readyForAgreement) {
    blockedReason = `MIRAI staff must finish configuring the agreement before signing is available: ${readiness.agreementMissing.join(", ")}.`;
  } else if (!currentCase.residenceId || !currentCase.residence || currentCase.priceUsd === null) {
    blockedReason = "Choose a residence of interest on My commitment before signing the reservation agreement.";
  } else if (!canSign) {
    blockedReason = `Signing is not available while your application is ${label.toLowerCase()}.`;
  }

  const buyerName = `${buyer.firstName ?? ""} ${buyer.lastName ?? ""}`.trim() || buyer.name;
  const liveText = renderAgreementText({
    buyer: { name: buyerName, email: buyer.email, phone: buyer.phone, country: buyer.country },
    buyerCase: {
      priceUsd: currentCase.priceUsd,
      residence: currentCase.residence,
      kycDocuments: currentCase.documents.filter((document) => document.type === "KYC").length,
    },
    settings: { ...settings, agreementTemplate: template.body },
    agreementDate: new Date(),
  });
  const agreementText = canSign || !signed ? liveText : (currentCase.agreementSnapshot as string);

  const signedDocs = currentCase.documents
    .filter((document) => document.type === "SIGNED_AGREEMENT" && !document.isFinal)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const latestSignedDoc = signedDocs.find((document) => document.status !== "NEEDS_ACTION") ?? signedDocs[0] ?? null;

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="STAGE 5 OF 9 · RESERVATION AGREEMENT"
        title="Reservation agreement"
        description="Check your details, download the PDF preview, read the agreement, then draw your signature to sign it on screen."
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Personalized agreement PDF</p>
          <p className="mt-1 text-xs leading-5 text-[#9FB3C8]">
            Version {template.version ?? "saved"} · populated with your name, residence, amount and the company details.
            Download an unsigned preview PDF to review or print before signing.
          </p>
        </div>
        <a className="btn btn-ghost btn-sm" href="/api/account/agreement/preview">
          Download preview PDF
        </a>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Application status</p>
          <p className="mt-1 text-sm font-medium text-white">{label}</p>
          <p className="mt-1 text-xs text-[#8CA3BA]">
            Agreement: {AGREEMENT_STATUS_LABELS[currentCase.agreementStatus] ?? currentCase.agreementStatus}
            {template.version ? ` · Template v${template.version}` : " · Saved template"}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Committed amount (locked on approval)</p>
          <p className="mt-1 text-sm font-medium text-white">
            {currentCase.priceUsd !== null ? formatUsd(currentCase.priceUsd) : "To be confirmed"}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Residence</p>
          <p className="mt-1 text-sm font-medium text-white">
            {currentCase.residence ? `${currentCase.residence.id} · ${currentCase.residence.floorLabel}` : "Not selected"}
          </p>
        </div>
      </section>

      {signed && latestSignedDoc && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1D2B] p-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Signed agreement PDF (preview)</p>
            <p className="mt-1 break-all text-sm text-white">{latestSignedDoc.originalName}</p>
            <p className="mt-1 text-xs text-[#8CA3BA]">
              Status: {latestSignedDoc.status.replaceAll("_", " ").toLowerCase()}. The final password-protected copies are
              issued when staff confirm your payment.
            </p>
          </div>
          <a className="btn btn-ghost btn-sm" href={`/api/account/documents/${latestSignedDoc.id}/download`}>
            Download signed PDF
          </a>
        </div>
      )}

      <BuyerAgreementSigner
        agreementText={agreementText}
        initialFirstName={buyer.firstName ?? buyer.name.split(/\s+/)[0] ?? ""}
        initialLastName={buyer.lastName ?? buyer.name.split(/\s+/).slice(1).join(" ") ?? ""}
        canSign={canSign}
        blockedReason={blockedReason}
        signedInfo={
          signed && currentCase.agreementSignedAt
            ? {
                signedAt: formatDate(currentCase.agreementSignedAt),
                signerName: currentCase.agreementSignerName ?? buyerName,
                version: currentCase.agreementVersion,
              }
            : null
        }
        staffMessage={status === "CHANGES_REQUESTED" ? currentCase.decisionReason : null}
        draftNotice={
          readiness.draft
            ? "DRAFT: This agreement text is an example adapted for MIRAI and is awaiting legal review and verified company details. The PDF you sign is marked DRAFT until MIRAI staff complete legal review. Take independent legal advice before signing."
            : null
        }
      />

      {blockedReason && currentCase.legalAcceptedAt && !hasKyc && (
        <p className="text-xs leading-5 text-[#8CA3BA]">
          Go to{" "}
          <Link href="/account/kyc" className="text-[#E7D3A8] hover:text-white">
            KYC documents
          </Link>{" "}
          to upload or skip KYC.
        </p>
      )}

      <p className="text-xs leading-5 text-[#8CA3BA]">
        Signing on screen records your drawn signature and a snapshot of the agreement text and residence price. If you
        change your residence after signing, you must sign the updated agreement again before staff review.
      </p>
    </div>
  );
}
