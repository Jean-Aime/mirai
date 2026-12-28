import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActor } from "@/lib/authz";
import { assertPermission } from "@/lib/rbac";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const [reservations, unassignedDocuments] = await Promise.all([
      prisma.buyerReservation.findMany({
      include: {
        buyer: { select: { id: true, name: true, email: true, phone: true, country: true } },
        residence: { select: { id: true, bedrooms: true, floorLabel: true, status: true } },
        payments: { orderBy: { createdAt: "desc" } },
        documents: {
          select: { id: true, type: true, title: true, status: true, originalName: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
      }),
      prisma.buyerDocument.findMany({
        where: { reservationId: null },
        select: {
          id: true,
          buyerId: true,
          type: true,
          title: true,
          status: true,
          originalName: true,
          createdAt: true,
          buyer: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);
    return NextResponse.json({ reservations, unassignedDocuments }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
