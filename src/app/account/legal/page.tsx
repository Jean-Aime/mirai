import Link from "next/link";
import { requireBuyerPageActor } from "@/lib/buyer-page-auth";
import {
  getBuyerPortalOverview,
  getLegalAcknowledgementState,
  listActiveLegalDocuments,
} from "@/lib/services/buyer-portal";
import { buyerProgramSummary, getProgramSettings } from "@/lib/buyer-program";
import { LEGAL_DOCUMENT_CATEGORY_LABELS } from "@/lib/buyer-workflow";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";
import { BuyerLegalAccept } from "@/components/buyer/BuyerLegalAccept";

export const dynamic = "force-dynamic";
export const metadata = { title: "Legal documents" };

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: Date | string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export default async function BuyerLegalPage() {
  const actor = await requireBuyerPageActor();
  const [overview, documents, settings, ackState] = await Promise.all([
    getBuyerPortalOverview(actor.id),
    listActiveLegalDocuments(),
    getProgramSettings(),
    getLegalAcknowledgementState(actor.id),
  ]);
  const currentCase = overview.currentCase;
  const program = buyerProgramSummary(settings);
  const alreadyAccepted = Boolean(currentCase?.legalAcceptedAt);
  const reackRequired = ackState.requiresReack;
  const reackAllowedStatuses = ["LEGAL_READ", "KYC_COMPLETED", "AWAITING_REVIEW", "CHANGES_REQUESTED"];
  const canAccept =
    documents.length > 0 &&
    ((currentCase?.status === "PLEDGE_CREATED" && !alreadyAccepted) ||
      (reackRequired && reackAllowedStatuses.includes(currentCase?.status ?? "")));
  const ackByDoc = new Map(ackState.documents.map((item) => [item.id, item]));

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="STEP 2 OF 3 · BUYER ACTION · APPLICATION STAGE 3 OF 9"
        title="Legal documents"
        description="Download and read each published document, tick the confirmation box, then click Continue. Your confirmation is recorded on the application with the document versions; staff cannot confirm it for you."
      />

      {program.draft && (
        <p className="rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
          These documents and the reservation agreement text are marked DRAFT for legal review. MIRAI staff will replace
          them with reviewed versions. Download or print your own copies.
        </p>
      )}

      {reackRequired && (
        <p className="rounded-xl border border-[#C9A45C]/30 bg-[#C9A45C]/5 p-3 text-xs leading-5 text-[#E7D3A8]">
          Updated legal documents are now published. Review the new versions below and confirm them again. Your earlier
          acknowledgement remains recorded against the earlier document versions.
        </p>
      )}

      {documents.length === 0 ? (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5">
          <p className="text-sm leading-6 text-[#9FB3C8]">
            MIRAI staff have not published the legal documents yet. Return to this page later; you cannot confirm the
            documents until at least one is published.
          </p>
        </section>
      ) : (
        <ul className="space-y-3">
          {documents.map((document) => {
            const ack = ackByDoc.get(document.id);
            return (
              <li key={document.id} className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-sans text-lg font-semibold tracking-tight text-white">{document.title}</h2>
                      <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-[#C6D3E0]">
                        {LEGAL_DOCUMENT_CATEGORY_LABELS[document.category] ?? document.category} · v{document.version}
                      </span>
                      {ack?.acknowledged ? (
                        <span className="rounded-full border border-[#136F48]/40 px-2 py-0.5 text-[10px] text-[#B6E3C9]">
                          Acknowledged v{document.version} · {formatDate(ack.acknowledgedAt)}
                        </span>
                      ) : (
                        <span className="rounded-full border border-[#C9A45C]/40 px-2 py-0.5 text-[10px] text-[#E7D3A8]">
                          Not yet acknowledged
                        </span>
                      )}
                    </div>
                    {document.description && (
                      <p className="mt-1 max-w-3xl text-sm leading-6 text-[#9FB3C8]">{document.description}</p>
                    )}
                    <p className="mt-2 break-all text-xs text-[#8CA3BA]">
                      {document.originalName} · PDF · {formatBytes(document.sizeBytes)}
                      {document.effectiveAt ? ` · Effective ${formatDate(document.effectiveAt)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      className="btn btn-ghost btn-sm"
                      href={`/api/account/legal-documents/${document.id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open PDF
                    </a>
                    <a className="btn btn-gold btn-sm" href={`/api/account/legal-documents/${document.id}/download`}>
                      Download PDF
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <BuyerLegalAccept
        alreadyAccepted={alreadyAccepted}
        reackRequired={reackRequired}
        canAccept={Boolean(canAccept)}
        documentCount={documents.length}
        documentIds={documents.map((document) => document.id)}
      />

      {currentCase && ["AWAITING_REVIEW", "CHANGES_REQUESTED", "APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(currentCase.status) && !reackRequired && (
        <p className="text-xs leading-5 text-[#8CA3BA]">
          Your legal-read confirmation is saved. You can always download active documents here. Continue with{" "}
          <Link href="/account" className="text-[#E7D3A8] hover:text-white">
            My commitment
          </Link>
          .
        </p>
      )}
      <p className="text-xs leading-5 text-[#8CA3BA]">
        Reading these documents does not replace independent legal advice. The agreement you sign next builds on them.
      </p>
    </div>
  );
}
