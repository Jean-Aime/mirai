import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

const statusSchema = z.object({ status: z.enum(["APPROVED", "NEEDS_ACTION", "AVAILABLE"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const { status } = statusSchema.parse(await readJson(request));
    const updated = await prisma.$transaction(async (transaction) => {
      const current = await transaction.buyerDocument.findUnique({
        where: { id },
        select: { id: true, buyerId: true, status: true, type: true },
      });
      if (!current) throw new ApiError(404, "Buyer document not found.");
      const document = await transaction.buyerDocument.update({
        where: { id },
        data: { status, reviewedById: actor.id, reviewedAt: new Date() },
        select: { id: true, status: true, reviewedAt: true },
      });
      await transaction.buyerActivity.create({
        data: {
          buyerId: current.buyerId,
          action: "DOCUMENT_REVIEWED",
          entityType: "BuyerDocument",
          entityId: id,
          details: { type: current.type, from: current.status, to: status },
          ipAddress: clientIpFromHeaders(request.headers),
        },
      });
      await logAudit(transaction, {
        actor,
        entityType: "BuyerDocument",
        entityId: id,
        action: "UPDATE",
        before: { status: current.status },
        after: { status },
        ipAddress: clientIpFromHeaders(request.headers),
      });
      return document;
    });
    return NextResponse.json({ document: updated });
  } catch (error) {
    return jsonError(error);
  }
}
