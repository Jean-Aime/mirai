import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { decryptBuyerDocument } from "@/lib/buyer-security";
import { readBuyerDocument } from "@/lib/buyer-document-storage";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const document = await prisma.buyerDocument.findUnique({
      where: { id },
      select: { id: true, buyerId: true, privateKey: true, originalName: true },
    });
    if (!document?.privateKey) throw new ApiError(404, "Buyer document not found.");
    const encrypted = await readBuyerDocument(document.privateKey);
    const content = decryptBuyerDocument(encrypted);
    const filename = (document.originalName ?? "buyer-document")
      .replace(/[^A-Za-z0-9._-]/g, "_")
      .slice(0, 120);

    // Access auditing: record who opened which private file, not its contents.
    await logAudit(prisma, {
      actor,
      entityType: "BuyerDocument",
      entityId: document.id,
      action: "DOWNLOAD",
      after: { buyerId: document.buyerId },
      ipAddress: clientIpFromHeaders(request.headers),
    });

    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${filename || "buyer-document"}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
