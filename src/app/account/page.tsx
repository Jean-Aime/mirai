import Link from "next/link";
import { requireBuyerActor } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "My residence" };

const STEPS = ["Request received", "Documents", "Agreement", "Review", "Approval", "Payments", "Complete"];
const STATUS_STEP: Record<string, number> = {
  REQUESTED: 0,
  UNDER_REVIEW: 3,
  AGREEMENT_READY: 2,
  SIGNED: 3,
  APPROVED: 4,
  PAYMENT_IN_PROGRESS: 5,
  COMPLETED: 6,
  CANCELLED: -1,
};

function money(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

export default async function BuyerDashboardPage() {
  const buyer = await requireBuyerActor();
  const reservations = await prisma.buyerReservation.findMany({
    where: { buyerId: buyer.id },
    include: {
      residence: { select: { id: true, bedrooms: true, floorLabel: true, type: true, viewLabel: true } },
      payments: { select: { amountUsd: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const current = reservations.find((reservation) => reservation.status !== "CANCELLED");
  const paid = current?.payments.filter((payment) => payment.status === "CONFIRMED").reduce((total, payment) => total + payment.amountUsd, 0) ?? 0;

  return (
    <div className="space-y-7">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">RESIDENT ACCOUNT</p>
          <h1 className="display mt-2 text-3xl text-white">My residence</h1>
          <p className="mt-2 text-sm text-[#9FB3C8]">A clear view of your MIRAI request and next steps.</p>
        </div>
        <Link href="/residences" className="btn btn-gold">Browse residences</Link>
      </section>

      {current ? (
        <section className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 sm:p-7">
          <div className="flex flex-wrap justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <p className="eyebrow">RESIDENCE REQUEST</p>
              <h2 className="display mt-2 text-2xl text-white">Unit {current.residence.id}</h2>
              <p className="mt-1 text-sm text-[#9FB3C8]">
                {current.residence.bedrooms} bedrooms · {current.residence.floorLabel} · {current.residence.viewLabel}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wider text-[#8CA3BA]">Proposed price</p>
              <p className="display mt-1 text-2xl text-[#E7D3A8]">{money(current.priceUsd)}</p>
              <p className="mt-1 text-xs text-[#8CA3BA]">{current.status.replaceAll("_", " ")}</p>
            </div>
          </div>
          <div className="mt-6 grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {STEPS.map((step, index) => {
              const activeStep = STATUS_STEP[current.status] ?? 0;
              const done = index < activeStep;
              const active = index === activeStep;
              return (
                <div key={step} className="flex items-center gap-2 sm:block">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs ${done ? "bg-[#136F48] text-white" : active ? "bg-[#C9A45C] text-[#07111A]" : "bg-white/10 text-[#9FB3C8]"}`}>
                    {done ? "✓" : index + 1}
                  </span>
                  <span className={`text-xs sm:mt-2 sm:block ${active ? "text-white" : "text-[#8CA3BA]"}`}>{step}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-6 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-3">
            <div><p className="text-xs text-[#8CA3BA]">Request ID</p><p className="mt-1 break-all font-mono text-xs text-[#C6D3E0]">{current.id}</p></div>
            <div><p className="text-xs text-[#8CA3BA]">Requested on</p><p className="mt-1 text-sm text-white">{current.createdAt.toLocaleDateString("en-US", { dateStyle: "long" })}</p></div>
            <div><p className="text-xs text-[#8CA3BA]">Payments recorded</p><p className="mt-1 text-sm text-white">{money(paid)} confirmed</p></div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/account/reservations" className="btn btn-gold">View request details</Link>
            <Link href="/account/kyc" className="btn btn-ghost">KYC documents (optional)</Link>
          </div>
          <p className="mt-4 text-xs leading-5 text-[#8CA3BA]">
            A residence request is not a confirmed sale or signed agreement. MIRAI staff will contact you about availability and next steps.
          </p>
        </section>
      ) : (
        <section className="rounded-2xl border border-[#C9A45C]/25 bg-[#0D1D2B] p-7 sm:p-10">
          <p className="eyebrow">GET STARTED</p>
          <h2 className="display mt-2 text-2xl text-white">Your enquiry is being followed up</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#9FB3C8]">
            New buyer access starts with an enquiry to the MIRAI team. Contact us if you would like to discuss a residence or update your preferences.
          </p>
          <Link href="/enquire" className="btn btn-gold mt-6">Contact the MIRAI team</Link>
        </section>
      )}

      {reservations.some((reservation) => reservation.status === "CANCELLED") && (
        <p className="text-xs text-[#8CA3BA]">
          Cancelled requests remain in your history for record keeping. Contact the MIRAI team if you need help.
        </p>
      )}
    </div>
  );
}
