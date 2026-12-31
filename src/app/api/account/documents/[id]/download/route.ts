import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { decryptBuyerDocument } from "@/lib/buyer-security";
import { readBuyerDocument } from "@/lib/buyer-document-storage";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-document-download:${buyer.id}`, 60, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many downloads. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    // Ownership is part of the query: another buyer's document returns 404.
    const document = await prisma.buyerDocument.findFirst({
      where: { id, buyerId: buyer.id },
      select: { id: true, privateKey: true, originalName: true, mimeType: true },
    });
    if (!document?.privateKey) throw new ApiError(404, "Document not found.");

    const stored = await readBuyerDocument(document.privateKey);
    const content = decryptBuyerDocument(stored);
    const safeName = (document.originalName ?? "buyer-document")
      .replace(/[^A-Za-z0-9._-]/g, "_")
      .slice(0, 120);

    await prisma.buyerActivity.create({
      data: {
        buyerId: buyer.id,
        action: "DOCUMENT_DOWNLOADED",
        entityType: "BuyerDocument",
        entityId: document.id,
        ipAddress: clientIpFromHeaders(request.headers),
      },
    });

    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": document.mimeType === "application/pdf" ? "application/pdf" : "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName || "buyer-document"}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
