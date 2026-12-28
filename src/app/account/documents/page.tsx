import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents" };

export default async function BuyerDocumentsPage() {
  const buyer = await requireBuyerActor();
  const documents = await prisma.buyerDocument.findMany({
    where: { buyerId: buyer.id },
    select: { id: true, type: true, title: true, status: true, originalName: true, privateKey: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">YOUR FILES</p>
        <h1 className="display mt-2 text-3xl text-white">Documents</h1>
        <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">Documents shared with or uploaded by you for your MIRAI account.</p>
      </header>
      {documents.length ? (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          {documents.map((document) => (
            <div key={document.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0D1D2B] px-5 py-4 last:border-b-0">
              <div>
                <p className="text-sm text-white">{document.title}</p>
                <p className="mt-1 text-xs text-[#8CA3BA]">{document.originalName ?? document.type} · {document.createdAt.toLocaleDateString("en-US", { dateStyle: "medium" })}</p>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-xs text-[#E7D3A8]">{document.status.replaceAll("_", " ")}</span>
                {document.privateKey && (
                  <a className="text-xs text-[#9FD0F2] hover:text-white" href={`/api/account/documents/${encodeURIComponent(document.id)}/download`}>Download</a>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-6 text-sm leading-6 text-[#9FB3C8]">
          No files are available yet. Any agreement must be prepared and provided by the MIRAI team; this prototype does not create legal agreements or signatures. <Link href="/account/kyc" className="text-[#E7D3A8] hover:text-white">Manage optional KYC files</Link>.
        </div>
      )}
    </div>
  );
}
