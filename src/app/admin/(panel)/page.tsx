import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSessionActor } from "@/lib/authz";
import { can } from "@/lib/rbac";
import { computeKpis } from "@/lib/kpis";
import { DashboardClient } from "@/components/admin/DashboardClient";
import { caseStatusLabel } from "@/lib/buyer-workflow";
import type {
  CrmStatus,
  EnquiryIntent,
  TimeOfDay,
  UnitStatus,
  UnitType,
} from "@/lib/types";
import type { BuyerOpsSummary } from "@/components/admin/BuyerOpsPanel";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const TIME_ORDER: Record<string, number> = { MORNING: 0, AFTERNOON: 1, LATE_AFTERNOON: 2 };

const FUNNEL_STEPS = [
  { key: "registered", label: "Registered", color: "#B99A62" },
  { key: "legal", label: "Legal read", color: "#A68A55" },
  { key: "kyc", label: "KYC / skip", color: "#5B806C" },
  { key: "agreement", label: "Agreement signed", color: "#3F6B57" },
  { key: "review", label: "Staff review", color: "#2F5B49" },
  { key: "approved", label: "Approved", color: "#244A3B" },
  { key: "complete", label: "Completed", color: "#183428" },
] as const;

function monthKey(date: Date) {
  return `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
}

async function loadBuyerOps(): Promise<BuyerOpsSummary> {
  const now = new Date();
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

  const [totalBuyers, reservations, buyers] = await Promise.all([
    prisma.buyerAccount.count(),
    prisma.buyerReservation.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        legalAcceptedAt: true,
        kycCompletedAt: true,
        agreementSignedAt: true,
        payments: { select: { status: true } },
        documents: {
          where: { type: "KYC", status: "PENDING_REVIEW" },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.buyerAccount.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        email: true,
        buyerCode: true,
        createdAt: true,
        reservations: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, status: true },
        },
      },
    }),
  ]);

  const isClosed = (status: string) => status === "REJECTED" || status === "CLOSED";
  const active = reservations.filter((r) => r.status !== "COMPLETE" && !isClosed(r.status));
  const awaitingReview = reservations.filter((r) => r.status === "AWAITING_REVIEW").length;
  const kycPending = reservations.filter(
    (r) => r.documents.length > 0 && !["APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(r.status)
  ).length;
  const agreementsAwaiting = reservations.filter(
    (r) => ["AWAITING_REVIEW", "CHANGES_REQUESTED"].includes(r.status) && r.agreementSignedAt
  ).length;
  const approved = reservations.filter((r) => r.status === "APPROVED").length;
  const paymentsAwaiting = reservations.reduce(
    (count, r) => count + r.payments.filter((p) => ["PENDING", "SUBMITTED", "UNDER_REVIEW"].includes(p.status)).length,
    0
  );
  const completed = reservations.filter((r) => r.status === "COMPLETE").length;

  const registered = reservations.length;
  const legal = reservations.filter((r) => r.legalAcceptedAt).length;
  const kyc = reservations.filter((r) => r.kycCompletedAt).length;
  const agreement = reservations.filter((r) => r.agreementSignedAt).length;
  const review = reservations.filter((r) =>
    ["AWAITING_REVIEW", "CHANGES_REQUESTED", "APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(r.status)
  ).length;
  const funnelCounts: Record<string, number> = {
    registered,
    legal,
    kyc,
    agreement,
    review,
    approved: reservations.filter((r) => ["APPROVED", "PAYMENT_SENT", "COMPLETE"].includes(r.status)).length,
    complete: completed,
  };

  const months: { key: string; label: string; count: number }[] = [];
  for (let index = 5; index >= 0; index -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1));
    months.push({
      key: monthKey(date),
      label: date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
      count: 0,
    });
  }
  const monthMap = new Map(months.map((month) => [month.key, month]));
  const buyerDates = await prisma.buyerAccount.findMany({
    where: { createdAt: { gte: sixMonthsAgo } },
    select: { createdAt: true },
  });
  for (const buyer of buyerDates) {
    const bucket = monthMap.get(monthKey(buyer.createdAt));
    if (bucket) bucket.count += 1;
  }

  const statusGroups = new Map<string, number>();
  for (const reservation of reservations) {
    const label = caseStatusLabel(reservation.status);
    statusGroups.set(label, (statusGroups.get(label) ?? 0) + 1);
  }
  const palette: Record<string, string> = {
    Complete: "#244A3B",
    Approved: "#B99A62",
    "Payment sent": "#A68A55",
    "Awaiting review": "#5B806C",
    "Changes requested": "#C58B35",
    Rejected: "#C65353",
    Closed: "#9AA19B",
  };
  const statusDistribution = Array.from(statusGroups.entries())
    .map(([label, count]) => ({
      label,
      count,
      color: palette[label] ?? "#8FA398",
    }))
    .sort((a, b) => b.count - a.count);

  const recentBuyers = buyers.map((buyer) => ({
    id: buyer.id,
    name: buyer.name,
    email: buyer.email,
    buyerCode: buyer.buyerCode,
    createdAt: buyer.createdAt.toISOString(),
    caseId: buyer.reservations[0]?.id ?? null,
    status: buyer.reservations[0]?.status ?? null,
  }));

  const pendingActions = [
    {
      label: "KYC documents to review",
      count: kycPending,
      href: "/admin/buyers?queue=kyc",
      tone: "gold" as const,
    },
    {
      label: "Agreements to review",
      count: agreementsAwaiting,
      href: "/admin/buyers?queue=agreements",
      tone: "forest" as const,
    },
    {
      label: "Applications awaiting decision",
      count: awaitingReview,
      href: "/admin/buyers?queue=review",
      tone: "forest" as const,
    },
    {
      label: "Payments awaiting verification",
      count: paymentsAwaiting,
      href: "/admin/buyers?queue=payments",
      tone: paymentsAwaiting > 0 ? ("gold" as const) : ("muted" as const),
    },
  ];

  return {
    totalBuyers,
    activeApplications: active.length,
    awaitingReview,
    kycPending,
    agreementsAwaiting,
    approved,
    paymentsAwaiting,
    completed,
    funnel: FUNNEL_STEPS.map((step) => ({
      label: step.label,
      count: funnelCounts[step.key] ?? 0,
      color: step.color,
    })),
    registrationTrend: months.map(({ label, count }) => ({ label, count })),
    statusDistribution,
    recentBuyers,
    pendingActions,
  };
}

export default async function DashboardPage() {
  const actor = await getSessionActor();
  const leadsAllowed = can(actor, "viewEnquiries");
  const buyersAllowed = can(actor, "manageBuyerReservations");

  const [units, leads, buyerOps] = await Promise.all([
    prisma.residence.findMany({ orderBy: { sortOrder: "asc" } }),
    leadsAllowed
      ? prisma.enquiry.findMany({
          orderBy: { createdAt: "desc" },
          include: { unit: { select: { id: true } } },
        })
      : Promise.resolve([]),
    buyersAllowed ? loadBuyerOps() : Promise.resolve(null),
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
      buyerOps={buyerOps}
    />
  );
}
