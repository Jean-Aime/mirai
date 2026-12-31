import { notFound } from "next/navigation";
import { BuyerCaseManager } from "@/components/admin/BuyerCaseManager";
import { getSessionActor } from "@/lib/authz";
import { assertPermission } from "@/lib/rbac";
import { listBuyerCasesForAdmin } from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buyers and applications" };

export default async function AdminBuyerCasesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getSessionActor();
  if (!actor) notFound();
  assertPermission(actor, "manageBuyerReservations");

  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);
  const initial = await listBuyerCasesForAdmin(actor, {
    q: first(params.q),
    queue: first(params.queue),
    status: first(params.status),
    assignedToId: first(params.assignedToId),
    page: Number(first(params.page) ?? "1") || 1,
    pageSize: 10,
  });
  const serialized = JSON.parse(JSON.stringify(initial)) as Parameters<typeof BuyerCaseManager>[0]["initialData"];

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">BUYER PIPELINE</p>
        <h1 className="display mt-2 text-3xl text-white">Buyer applications</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#9FB3C8]">
          Review each buyer&apos;s progress, guide them through required steps, and review documents and payments. Buyers
          complete their own identity and legal confirmations; staff record decisions and approvals here. For legal
          documents, publish them in Buyer program settings, then monitor the buyer&apos;s confirmation and timestamp in
          the application details. Never confirm on a buyer&apos;s behalf.
        </p>
      </header>
      <BuyerCaseManager initialData={serialized} initialQueue={first(params.queue) ?? ""} />
    </div>
  );
}
