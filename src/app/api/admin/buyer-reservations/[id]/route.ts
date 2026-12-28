import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

const statusSchema = z.object({
  status: z.enum([
    "REQUESTED",
    "UNDER_REVIEW",
    "AGREEMENT_READY",
    "SIGNED",
    "APPROVED",
    "PAYMENT_IN_PROGRESS",
    "COMPLETED",
    "CANCELLED",
  ]),
});

const TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["AGREEMENT_READY", "CANCELLED"],
  AGREEMENT_READY: ["SIGNED", "CANCELLED"],
  SIGNED: ["APPROVED"],
  APPROVED: ["PAYMENT_IN_PROGRESS"],
  PAYMENT_IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const { status } = statusSchema.parse(await readJson(request));
    const updated = await prisma.$transaction(async (transaction) => {
      const current = await transaction.buyerReservation.findUnique({
        where: { id },
        include: {
          residence: { select: { id: true, status: true } },
          payments: { where: { status: "CONFIRMED" }, select: { id: true } },
        },
      });
      if (!current) throw new ApiError(404, "Buyer request not found.");
      if (!TRANSITIONS[current.status]?.includes(status)) {
        throw new ApiError(409, `Cannot move a request from ${current.status.replaceAll("_", " ")} to ${status.replaceAll("_", " ")}.`);
      }

      if (status === "AGREEMENT_READY") {
        const agreement = await transaction.buyerDocument.findFirst({
          where: { reservationId: id, type: "AGREEMENT", status: "AVAILABLE", privateKey: { not: null } },
          select: { id: true },
        });
        if (!agreement) throw new ApiError(409, "Upload the prepared agreement before marking it ready for the buyer.");
      }
      if (status === "APPROVED") {
        const reserved = await transaction.residence.updateMany({
          where: { id: current.residenceId, status: "AVAILABLE" },
          data: { status: "RESERVED" },
        });
        if (reserved.count !== 1) {
          throw new ApiError(409, "The residence is no longer available. Review its inventory status before approving.");
        }
      }
      if (status === "CANCELLED" && current.payments.length > 0) {
        throw new ApiError(409, "A request with confirmed payments needs a separate finance review before cancellation.");
      }
      if (status === "COMPLETED" && current.confirmedAmountUsd < current.priceUsd) {
        throw new ApiError(409, "A request cannot be completed until the full proposed amount is recorded as paid.");
      }

      const row = await transaction.buyerReservation.update({
        where: { id },
        data: {
          status,
          cancelledAt: status === "CANCELLED" ? new Date() : null,
          agreementSignedAt: status === "SIGNED" ? new Date() : current.agreementSignedAt,
        },
        select: { id: true, status: true, residenceId: true, agreementSignedAt: true, cancelledAt: true },
      });
      await transaction.buyerActivity.create({
        data: {
          buyerId: current.buyerId,
          action: "RESERVATION_STATUS_UPDATED",
          entityType: "BuyerReservation",
          entityId: id,
          details: { from: current.status, to: status },
          ipAddress: clientIpFromHeaders(request.headers),
        },
      });
      await logAudit(transaction, {
        actor,
        entityType: "BuyerReservation",
        entityId: id,
        action: "UPDATE",
        before: { status: current.status },
        after: { status },
        ipAddress: clientIpFromHeaders(request.headers),
      });
      if (status === "APPROVED") {
        await logAudit(transaction, {
          actor,
          entityType: "Residence",
          entityId: current.residenceId,
          action: "UPDATE",
          before: { status: current.residence.status },
          after: { status: "RESERVED" },
          ipAddress: clientIpFromHeaders(request.headers),
        });
      }
      return row;
    });
    return NextResponse.json({ reservation: updated });
  } catch (error) {
    return jsonError(error);
  }
}
