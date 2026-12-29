import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

const paymentSchema = z.object({
  label: z.string().trim().min(2).max(80),
  amountUsd: z.number().int().positive().max(100_000_000),
  receiptReference: z.string().trim().max(120).optional().nullable(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const input = paymentSchema.parse(await readJson(request));

    const payment = await prisma.$transaction(async (transaction) => {
      const reservation = await transaction.buyerReservation.findUnique({
        where: { id },
        include: { payments: { where: { status: "CONFIRMED" }, select: { amountUsd: true } } },
      });
      if (!reservation) throw new ApiError(404, "Buyer request not found.");
      if (reservation.status !== "APPROVED" && reservation.status !== "PAYMENT_IN_PROGRESS") {
        throw new ApiError(409, "Payments can only be recorded after a request is approved.");
      }
      if (reservation.priceUsd === null) {
        throw new ApiError(409, "This request has no price snapshot. Set the residence price first.");
      }
      const confirmedTotal = reservation.payments.reduce((sum, item) => sum + item.amountUsd, 0);
      if (confirmedTotal + input.amountUsd > reservation.priceUsd) {
        throw new ApiError(422, "Confirmed payments cannot exceed the proposed residence price.");
      }
      const reservedAmount = await transaction.buyerReservation.updateMany({
        where: {
          id,
          status: { in: ["APPROVED", "PAYMENT_IN_PROGRESS"] },
          confirmedAmountUsd: { lte: reservation.priceUsd - input.amountUsd },
        },
        data: {
          confirmedAmountUsd: { increment: input.amountUsd },
          status: "PAYMENT_IN_PROGRESS",
        },
      });
      if (reservedAmount.count !== 1) {
        throw new ApiError(409, "The confirmed total changed or would exceed the proposed residence price.");
      }

      const created = await transaction.buyerPayment.create({
        data: {
          reservationId: id,
          label: input.label,
          amountUsd: input.amountUsd,
          status: "CONFIRMED",
          receiptReference: input.receiptReference?.trim() || null,
          paidAt: new Date(),
          recordedById: actor.id,
        },
      });
      await transaction.buyerActivity.create({
        data: {
          buyerId: reservation.buyerId,
          action: "MANUAL_PAYMENT_RECORDED",
          entityType: "BuyerPayment",
          entityId: created.id,
          details: { amountUsd: created.amountUsd, label: created.label },
          ipAddress: clientIpFromHeaders(request.headers),
        },
      });
      await logAudit(transaction, {
        actor,
        entityType: "BuyerPayment",
        entityId: created.id,
        action: "CREATE",
        after: { reservationId: id, label: created.label, amountUsd: created.amountUsd, status: created.status },
        ipAddress: clientIpFromHeaders(request.headers),
      });
      if (reservation.status === "APPROVED") {
        await logAudit(transaction, {
          actor,
          entityType: "BuyerReservation",
          entityId: id,
          action: "UPDATE",
          before: { status: "APPROVED" },
          after: { status: "PAYMENT_IN_PROGRESS" },
          ipAddress: clientIpFromHeaders(request.headers),
        });
      }
      return created;
    });
    return NextResponse.json({ payment }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
