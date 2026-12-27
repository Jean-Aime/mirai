import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSessionActor } from "@/lib/authz";
import { can } from "@/lib/rbac";
import { ResidencesClient } from "@/components/admin/ResidencesClient";
import type { CrmStatus, ResidenceDTO } from "@/lib/types";

export const metadata: Metadata = { title: "Residences" };
export const dynamic = "force-dynamic";

interface LeadOption {
  id: string;
  fullName: string;
  crmStatus: CrmStatus;
  unitId: string | null;
}

export default async function ResidencesPage({
  searchParams,
}: {
  searchParams: Promise<{ unit?: string }>;
}) {
  const actor = await getSessionActor();
  const { unit } = await searchParams;

  const [units, leads] = await Promise.all([
    prisma.residence.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    can(actor, "viewEnquiries")
      ? prisma.enquiry.findMany({
          where: { crmStatus: { not: "CLOSED" } },
          orderBy: { createdAt: "desc" },
          select: { id: true, fullName: true, crmStatus: true, unitId: true },
        })
      : Promise.resolve([]),
  ]);

  const payload = JSON.parse(JSON.stringify(units)) as ResidenceDTO[];
  const leadPayload = JSON.parse(JSON.stringify(leads)) as LeadOption[];

  return (
    <ResidencesClient
      actor={actor!}
      units={payload}
      leads={leadPayload}
      canEdit={can(actor, "editResidences")}
      canEditStructural={can(actor, "editStructural")}
      canDelete={can(actor, "deleteResidence")}
      initialUnitId={unit ?? null}
    />
  );
}
