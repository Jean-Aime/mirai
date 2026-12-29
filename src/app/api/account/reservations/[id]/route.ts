import { NextResponse } from "next/server";
import { requireBuyerActor, clientIpFromHeaders } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const { id } = await context.params;
    const result = await prisma.$transaction(async (transaction) => {
      const reservation = await transaction.buyerReservation.findFirst({
        where: { id, buyerId: buyer.id },
        select: { id: true, status: true },
      });
      if (!reservation) throw new ApiError(404, "Reservation request not found.");
      if (!["REQUESTED", "UNDER_REVIEW"].includes(reservation.status)) {
        throw new ApiError(409, "Only requests awaiting review can be cancelled in the portal.");
      }

      const updated = await transaction.buyerReservation.updateMany({
        where: { id, buyerId: buyer.id, status: reservation.status },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      if (updated.count !== 1) throw new ApiError(409, "This request changed. Refresh and try again.");
      await transaction.buyerCaseStatusHistory.create({
        data: {
          reservationId: id,
          fromStatus: reservation.status,
          toStatus: "CANCELLED",
          changedByBuyerId: buyer.id,
          reason: "Cancelled by buyer",
        },
      });
      await transaction.buyerActivity.create({
        data: {
          buyerId: buyer.id,
          action: "RESIDENCE_REQUEST_CANCELLED",
          entityType: "BuyerReservation",
          entityId: id,
          ipAddress: clientIpFromHeaders(request.headers),
        },
      });
      return { id };
    });

    return NextResponse.json({ ...result, message: "The residence request was cancelled." });
  } catch (error) {
    return jsonError(error);
  }
}
