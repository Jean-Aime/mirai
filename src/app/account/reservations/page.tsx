import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { CancelReservationButton } from "@/components/buyer/CancelReservationButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "My requests" };

function money(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

export default async function BuyerReservationsPage() {
  const buyer = await requireBuyerActor();
  const reservations = await prisma.buyerReservation.findMany({
    where: { buyerId: buyer.id },
    include: {
      residence: { select: { id: true, bedrooms: true, floorLabel: true, viewLabel: true } },
      payments: { orderBy: { createdAt: "desc" } },
      documents: { select: { id: true, title: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">RESERVATION HISTORY</p>
        <h1 className="display mt-2 text-3xl text-white">My requests</h1>
        <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">Check status, documents and any payment records added by MIRAI staff.</p>
      </header>
      {reservations.length ? reservations.map((reservation) => {
        const confirmed = reservation.payments.filter((payment) => payment.status === "CONFIRMED").reduce((total, payment) => total + payment.amountUsd, 0);
        const canCancel = reservation.status === "REQUESTED" || reservation.status === "UNDER_REVIEW";
        return (
          <section key={reservation.id} className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow">UNIT {reservation.residence.id} · REQUEST {reservation.id.slice(-8).toUpperCase()}</p>
                <h2 className="display mt-2 text-2xl text-white">{reservation.residence.bedrooms} bedrooms</h2>
                <p className="mt-1 text-sm text-[#9FB3C8]">{reservation.residence.floorLabel} · {reservation.residence.viewLabel}</p>
              </div>
              <span className="rounded-full border border-white/15 px-3 py-1.5 text-xs uppercase tracking-wider text-[#E7D3A8]">{reservation.status.replaceAll("_", " ")}</span>
            </div>
            <div className="mt-5 grid gap-4 border-y border-white/10 py-4 sm:grid-cols-3">
              <div><p className="text-xs text-[#8CA3BA]">Proposed price</p><p className="mt-1 text-white">{money(reservation.priceUsd)}</p></div>
              <div><p className="text-xs text-[#8CA3BA]">Requested on</p><p className="mt-1 text-white">{reservation.createdAt.toLocaleDateString("en-US", { dateStyle: "long" })}</p></div>
              <div><p className="text-xs text-[#8CA3BA]">Confirmed payments</p><p className="mt-1 text-white">{money(confirmed)}</p></div>
            </div>
            <div className="mt-4">
              <h3 className="text-sm font-medium text-white">Payment activity</h3>
              {reservation.payments.length ? (
                <ul className="mt-2 divide-y divide-white/10">
                  {reservation.payments.map((payment) => (
                    <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                      <span className="text-[#C6D3E0]">{payment.label}</span>
                      <span className="text-[#9FB3C8]">{money(payment.amountUsd)} · {payment.status.toLowerCase()}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs leading-5 text-[#8CA3BA]">No payments have been recorded. Do not send funds based on this portal; contact MIRAI staff for verified payment instructions.</p>
              )}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href="/account/documents" className="btn btn-ghost">View documents</Link>
              {canCancel && <CancelReservationButton id={reservation.id} />}
              {!canCancel && reservation.status !== "CANCELLED" && <span className="text-xs text-[#8CA3BA]">For changes, contact the MIRAI team.</span>}
            </div>
            {reservation.status === "CANCELLED" && <p className="mt-4 text-xs text-[#8CA3BA]">This cancelled request is retained in your account history.</p>}
          </section>
        );
      }) : (
        <div className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-7 text-sm text-[#9FB3C8]">
          You do not have a residence request yet. <Link href="/enquire" className="text-[#E7D3A8] hover:text-white">Contact the MIRAI team</Link>.
        </div>
      )}
    </div>
  );
}
