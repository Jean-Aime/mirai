import { notFound } from "next/navigation";
import { BuyerCaseManager } from "@/components/admin/BuyerCaseManager";
import { getSessionActor } from "@/lib/authz";
import { assertPermission } from "@/lib/rbac";
import { listBuyerCasesForAdmin } from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buyers and cases" };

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
        <p className="eyebrow">SALES MANAGEMENT</p>
        <h1 className="display mt-2 text-3xl text-white">Buyers & cases</h1>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-[#9FB3C8]">
          Review new registrations, cases, requested documents and reported payments. Buyers submit information online;
          only authorized staff approve, reject, request documents, confirm payments or close a case. No digital
          signature or payment gateway is provided.
        </p>
      </header>
      <BuyerCaseManager initialData={serialized} />
    </div>
  );
}
