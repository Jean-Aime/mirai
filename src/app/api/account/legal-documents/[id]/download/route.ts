import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { getActiveLegalDocumentForBuyer } from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-legal-download:${buyer.id}`, 90, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many downloads. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    const document = await getActiveLegalDocumentForBuyer(id);
    await prisma.buyerActivity.create({
      data: {
        buyerId: buyer.id,
        action: "LEGAL_DOCUMENT_DOWNLOADED",
        entityType: "BuyerLegalDocument",
        entityId: id,
        ipAddress: clientIpFromHeaders(request.headers),
      },
    });
    const safeName = document.fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
    return new NextResponse(new Uint8Array(document.content), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(document.content.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
