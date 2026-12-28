import { notFound } from "next/navigation";
import { BuyerReservationManager } from "@/components/admin/BuyerReservationManager";
import { getSessionActor } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buyer requests" };

export default async function AdminBuyerRequestsPage() {
  const actor = await getSessionActor();
  if (!actor) notFound();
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
  const rows = JSON.parse(JSON.stringify(reservations)) as Parameters<typeof BuyerReservationManager>[0]["initialRows"];
  const looseDocs = JSON.parse(JSON.stringify(unassignedDocuments)) as Parameters<typeof BuyerReservationManager>[0]["initialUnassignedDocuments"];

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">SALES MANAGEMENT</p>
        <h1 className="display mt-2 text-3xl text-white">Buyer requests</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#9FB3C8]">
          Review buyer requests, securely share locally stored agreement PDFs, mark externally signed agreements, and track payments manually. No agreement signing or payment gateway is provided.
        </p>
      </header>
      <BuyerReservationManager initialRows={rows} initialUnassignedDocuments={looseDocs} />
    </div>
  );
}
