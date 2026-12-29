import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { isTerminalCaseStatus } from "@/lib/buyer-workflow";
import { getBuyerPortalOverview } from "@/lib/services/buyer-portal";
import { BuyerDocumentCenter } from "@/components/buyer/BuyerDocumentCenter";
import { BuyerPageHeader } from "@/components/buyer/BuyerPageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents and requests" };

export default async function BuyerDocumentsPage() {
  const actor = await requireBuyerActor();
  const { currentCase } = await getBuyerPortalOverview(actor.id);
  const config = getBuyerPortalConfig();

  if (!currentCase) {
    return (
      <div className="space-y-5">
        <BuyerPageHeader
          eyebrow="BUYER PORTAL"
          title="Documents & requests"
          description="Upload files, track staff review and respond to open requests."
        />
        <p className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 text-sm text-[#9FB3C8]">
          No active case found. <Link href="/enquire" className="text-[#E7D3A8] hover:text-white">Contact the MIRAI team</Link>.
        </p>
      </div>
    );
  }

  const requests = currentCase.documentRequests.map((request) => ({
    id: request.id,
    title: request.title,
    reason: request.reason,
    allowedFormats: request.allowedFormats,
    maxSizeMb: request.maxSizeMb,
    status: request.status,
    documentType: request.documentType,
    staffNote: request.staffNote,
    createdAt: request.createdAt.toISOString(),
  }));
  const documents = currentCase.documents.map((document) => ({
    id: document.id,
    title: document.title,
    type: document.type,
    status: document.status,
    originalName: document.originalName,
    sizeBytes: document.sizeBytes,
    requestId: document.requestId,
    reviewNote: document.reviewNote,
    createdAt: document.createdAt.toISOString(),
  }));
  const canUpload = !isTerminalCaseStatus(currentCase.status);
  const outstandingRequests = requests.filter((request) =>
    ["REQUESTED", "NEEDS_ACTION"].includes(request.status)
  );
  const identityDocuments = currentCase.documents.filter((document) => document.type === "IDENTITY");
  const identityReviewed = identityDocuments.some((document) => document.status === "APPROVED");

  return (
    <div className="space-y-5">
      <BuyerPageHeader
        eyebrow="BUYER PORTAL"
        title="Documents & requests"
        description="Upload verification files, track staff review and respond to open requests."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">IDENTITY & DOCUMENTS</p>
              <h2 className="display mt-1.5 text-lg text-white">Staff review is separate</h2>
            </div>
            <span className="chip border-white/10 text-[#C6D3E0]">
              {identityReviewed ? "Verified" : "Not verified"}
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-[#9FB3C8]">
            Uploading a file does not prove identity. The MIRAI team reviews each document and updates its status here.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8CA3BA]">Case reference</span>
            <span className="break-all font-mono text-[11px] text-[#C6D3E0]">{currentCase.id}</span>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="display text-lg text-white">Outstanding requests</h2>
            <span className="grid h-7 min-w-7 place-items-center rounded-full bg-white/10 px-2 text-xs text-[#C6D3E0]">
              {outstandingRequests.length}
            </span>
          </div>
          {outstandingRequests.length ? (
            <ul className="mt-3 space-y-2">
              {outstandingRequests.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0A1622]/60 px-3 py-2.5">
                  <span className="text-sm text-white">{request.title}</span>
                  <Link href={`/account/documents#request-${request.id}`} className="text-xs font-medium text-[#E7D3A8] hover:text-white">
                    Open request
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-[#0A1622]/60 p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#136F48]/20 text-[#B6E3C9]" aria-hidden="true">✓</span>
              <div>
                <p className="text-sm font-medium text-white">Nothing is requested from you right now.</p>
                <p className="mt-0.5 text-xs leading-4 text-[#9FB3C8]">The team will list any required documents here.</p>
              </div>
            </div>
          )}
        </section>
      </div>

      <BuyerDocumentCenter
        requests={requests}
        documents={documents}
        fileDescription={`Files attached to ${currentCase.residence
          ? `Residence ${currentCase.residence.id} · ${currentCase.residence.bedrooms} bedrooms · ${currentCase.residence.floorLabel}`
          : "your case"}`}
        uploadEnabled={config.ready}
        blockedReason={config.ready ? null : config.issues.join(" ")}
        canUpload={canUpload}
      />
    </div>
  );
}
