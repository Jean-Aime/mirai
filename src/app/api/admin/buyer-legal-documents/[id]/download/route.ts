import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { logAudit } from "@/lib/audit";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";
import { getLegalDocumentForAdmin } from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const document = await getLegalDocumentForAdmin(actor, id);
    await logAudit(prisma, {
      actor,
      entityType: "BuyerLegalDocument",
      entityId: id,
      action: "DOWNLOAD",
      ipAddress: clientIpFromHeaders(request.headers),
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
