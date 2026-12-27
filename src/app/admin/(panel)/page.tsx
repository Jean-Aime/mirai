import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSessionActor } from "@/lib/authz";
import { can } from "@/lib/rbac";
import { computeKpis } from "@/lib/kpis";
import { DashboardClient } from "@/components/admin/DashboardClient";
import type {
  CrmStatus,
  EnquiryIntent,
  TimeOfDay,
  UnitStatus,
  UnitType,
} from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const TIME_ORDER: Record<string, number> = { MORNING: 0, AFTERNOON: 1, LATE_AFTERNOON: 2 };

export default async function DashboardPage() {
  const actor = await getSessionActor();
  const leadsAllowed = can(actor, "viewEnquiries");

  const [units, leads] = await Promise.all([
    prisma.residence.findMany({ orderBy: { sortOrder: "asc" } }),
    leadsAllowed
      ? prisma.enquiry.findMany({
          orderBy: { createdAt: "desc" },
          include: { unit: { select: { id: true } } },
        })
      : Promise.resolve([]),
  ]);

  const kpis = computeKpis(units, leads);

  const miniUnits = units.map((u) => ({
    id: u.id,
    status: u.status as UnitStatus,
    type: u.type as UnitType,
    floor: u.floor,
    columnSlot: u.columnSlot,
    priceUsd: u.priceUsd,
    floorLabel: u.floorLabel,
  }));

  const upcoming = leads
    .filter((l) => l.crmStatus === "VIEWING_SCHEDULED")
    .sort((a, b) => {
      const da = a.preferredDate ?? "9999-12-31";
      const db = b.preferredDate ?? "9999-12-31";
      if (da !== db) return da < db ? -1 : 1;
      return (TIME_ORDER[a.timeOfDay ?? ""] ?? 9) - (TIME_ORDER[b.timeOfDay ?? ""] ?? 9);
    })
    .slice(0, 5)
    .map((l) => ({
      id: l.id,
      fullName: l.fullName,
      unitId: l.unit?.id ?? null,
      preferredDate: l.preferredDate,
      timeOfDay: (l.timeOfDay as TimeOfDay | null) ?? null,
      viewingConfirmedAt: l.viewingConfirmedAt ? l.viewingConfirmedAt.toISOString() : null,
      phone: l.phone,
    }));

  const recentLeads = leads.slice(0, 5).map((l) => ({
    id: l.id,
    fullName: l.fullName,
    intent: l.intent as EnquiryIntent,
    crmStatus: l.crmStatus as CrmStatus,
    createdAt: l.createdAt.toISOString(),
    unitId: l.unit?.id ?? null,
  }));

  return (
    <DashboardClient
      actorRole={actor?.role ?? "VIEWER"}
      leadsAllowed={leadsAllowed}
      canEditUnits={can(actor, "editResidences")}
      kpis={kpis}
      units={miniUnits}
      upcoming={upcoming}
      recentLeads={recentLeads}
    />
  );
}
