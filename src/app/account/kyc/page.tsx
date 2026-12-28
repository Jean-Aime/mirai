import { DocumentUpload } from "@/components/buyer/DocumentUpload";
import { requireBuyerActor } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "KYC documents" };

export default async function BuyerKycPage() {
  const buyer = await requireBuyerActor();
  const documents = await prisma.buyerDocument.findMany({
    where: { buyerId: buyer.id, type: { in: ["IDENTITY", "PROOF_OF_ADDRESS"] } },
    select: { id: true, type: true, status: true, originalName: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">IDENTITY & VERIFICATION</p>
        <h1 className="display mt-2 text-3xl text-white">KYC documents</h1>
        <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">
          Upload supporting documents only when requested by the MIRAI team. For this local prototype, use sample or test documents only, never real identity or financial records.
        </p>
      </header>
      <div className="rounded-xl border border-[#C9A45C]/25 bg-[#C9A45C]/5 p-4 text-xs leading-5 text-[#E7D3A8]">
        Local development only: files are encrypted at rest in a private folder and served only to their owner. This storage is not configured for production, and no document review workflow is enabled yet.
      </div>
      <DocumentUpload />
      <section>
        <h2 className="display mb-3 text-xl text-white">Uploaded files</h2>
        {documents.length ? (
          <div className="overflow-hidden rounded-2xl border border-white/10">
            {documents.map((document) => (
              <div key={document.id} className="flex flex-wrap justify-between gap-3 border-b border-white/10 bg-[#0D1D2B] px-5 py-4 last:border-b-0">
                <div><p className="text-sm text-white">{document.type === "IDENTITY" ? "Identity document" : "Proof of address"}</p><p className="mt-1 text-xs text-[#8CA3BA]">{document.originalName} · {document.createdAt.toLocaleDateString("en-US", { dateStyle: "medium" })}</p></div>
                <span className="text-xs text-[#E7D3A8]">{document.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 text-sm text-[#9FB3C8]">No KYC files uploaded. You may skip this step until the MIRAI team requests documents.</p>
        )}
      </section>
    </div>
  );
}
