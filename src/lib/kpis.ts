import type { CrmStatus, ResidenceDTO, UnitType } from "./types";

export interface DashboardKpis {
  total: number;
  available: number;
  availableByType: Record<UnitType, number>;
  reserved: number;
  booked: number;
  sold: number;
  unavailable: number;
  soldBookedPct: number;
  pipelineValueUsd: number;
  openEnquiries: number;
  overdueEnquiries: number;
}

type UnitLike = Pick<ResidenceDTO, "status" | "type" | "priceUsd">;
type LeadLike = { crmStatus: CrmStatus; createdAt?: string | Date };

export function computeKpis(
  residences: UnitLike[],
  leads: LeadLike[],
  now: Date = new Date()
): DashboardKpis {
  const availableByType: Record<UnitType, number> = { ONE_BR: 0, TWO_BR: 0, THREE_BR: 0, PENTHOUSE: 0 };
  let available = 0;
  let reserved = 0;
  let booked = 0;
  let sold = 0;
  let unavailable = 0;
  let pipelineValueUsd = 0;

  for (const unit of residences) {
    switch (unit.status) {
      case "AVAILABLE":
        available += 1;
        availableByType[unit.type] += 1;
        break;
      case "RESERVED":
        reserved += 1;
        break;
      case "BOOKED":
        booked += 1;
        break;
      case "SOLD":
        sold += 1;
        break;
      case "UNAVAILABLE":
        unavailable += 1;
        break;
    }
    if (unit.status === "AVAILABLE" || unit.status === "RESERVED" || unit.status === "BOOKED") {
      pipelineValueUsd += unit.priceUsd ?? 0;
    }
  }

  const total = residences.length;
  const openEnquiries = leads.filter(
    (l) => l.crmStatus === "NEW" || l.crmStatus === "VIEWING_SCHEDULED"
  ).length;
  const overdueEnquiries = leads.filter(
    (l) =>
      l.crmStatus === "NEW" &&
      l.createdAt !== undefined &&
      now.getTime() - new Date(l.createdAt).getTime() > 24 * 60 * 60 * 1000
  ).length;

  return {
    total,
    available,
    availableByType,
    reserved,
    booked,
    sold,
    unavailable,
    soldBookedPct: total === 0 ? 0 : Math.round(((booked + sold) / total) * 100),
    pipelineValueUsd,
    openEnquiries,
    overdueEnquiries,
  };
}
