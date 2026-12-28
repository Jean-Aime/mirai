import { requireBuyerActor } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit history" };

export default async function BuyerActivityPage() {
  const buyer = await requireBuyerActor();
  const activity = await prisma.buyerActivity.findMany({
    where: { buyerId: buyer.id },
    select: { id: true, action: true, entityType: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">ACCOUNT RECORDS</p>
        <h1 className="display mt-2 text-3xl text-white">Audit history</h1>
        <p className="mt-2 text-sm leading-6 text-[#9FB3C8]">Recent security and residence-account actions.</p>
      </header>
      {activity.length ? (
        <ol className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10">
          {activity.map((item) => (
            <li key={item.id} className="flex flex-wrap justify-between gap-3 bg-[#0D1D2B] px-5 py-4">
              <div>
                <p className="text-sm text-white">{item.action.replaceAll("_", " ").toLowerCase()}</p>
                {item.entityType && <p className="mt-1 text-xs text-[#8CA3BA]">{item.entityType}</p>}
              </div>
              <time className="text-xs text-[#9FB3C8]" dateTime={item.createdAt.toISOString()}>{item.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-2xl border border-white/10 bg-[#0D1D2B] p-5 text-sm text-[#9FB3C8]">No activity recorded yet.</p>
      )}
    </div>
  );
}
