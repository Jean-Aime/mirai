import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getSessionActor } from "@/lib/authz";
import { can } from "@/lib/rbac";
import { ContentClient } from "@/components/admin/ContentClient";
import { Restricted } from "@/components/admin/Restricted";
import {
  AMENITY_SLOTS,
  type AmenityDTO,
  type BuyingStep,
  type FaqDTO,
  type MilestoneDTO,
  type PoiDTO,
} from "@/lib/types";

export const metadata: Metadata = { title: "Content" };
export const dynamic = "force-dynamic";

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getSessionActor();
  const { tab } = await searchParams;

  if (!can(actor, "viewDashboard")) {
    return <Restricted title="Content" message="Sign in to view website content." />;
  }

  const [milestones, faqs, pois, amenities, settings, units] = await Promise.all([
    prisma.paymentMilestone.findMany({ orderBy: { orderIndex: "asc" } }),
    prisma.faqItem.findMany({ orderBy: { orderIndex: "asc" } }),
    prisma.poi.findMany({ orderBy: [{ sortOrder: "asc" }, { distanceMeters: "asc" }] }),
    prisma.amenityItem.findMany(),
    prisma.siteSettings.findUnique({ where: { id: "default" } }),
    prisma.residence.findMany({
      where: { status: "AVAILABLE", priceUsd: { not: null } },
      select: { type: true, priceUsd: true },
    }),
  ]);

  const slotOrder = AMENITY_SLOTS.map((s) => s.key);
  const orderedAmenities = [...amenities].sort(
    (a, b) => slotOrder.indexOf(a.slotKey) - slotOrder.indexOf(b.slotKey)
  );

  const twoBrPrices = units.filter((u) => u.type === "TWO_BR").map((u) => u.priceUsd ?? 0);
  const threeBrPrices = units.filter((u) => u.type === "THREE_BR").map((u) => u.priceUsd ?? 0);

  const payload = JSON.parse(
    JSON.stringify({
      milestones,
      faqs,
      pois,
      amenities: orderedAmenities,
    })
  ) as { milestones: MilestoneDTO[]; faqs: FaqDTO[]; pois: PoiDTO[]; amenities: AmenityDTO[] };

  const initialTab =
    tab === "location" || tab === "amenities" || tab === "legal" ? tab : "buying";

  return (
    <ContentClient
      canEdit={can(actor, "editContent")}
      initialTab={initialTab}
      milestones={payload.milestones}
      faqs={payload.faqs}
      pois={payload.pois}
      amenities={payload.amenities}
      fromPrices={{
        twoBr: twoBrPrices.length ? Math.min(...twoBrPrices) : 290000,
        threeBr: threeBrPrices.length ? Math.min(...threeBrPrices) : 320000,
      }}
      site={{
        address: settings?.address ?? "36 KG 2 Ave, Kigali, Rwanda",
        siteLat: settings?.siteLat ?? -1.9448,
        siteLng: settings?.siteLng ?? 30.0886,
      }}
      buying={{
        handoverLabel: settings?.handoverLabel ?? "Q3 2028",
        buyingSteps: (settings?.buyingSteps as unknown as BuyingStep[]) ?? [],
        reservingCopy: settings?.reservingCopy ?? "",
        buyingAbroadCopy: settings?.buyingAbroadCopy ?? "",
      }}
      legal={{
        developerName: settings?.developerName ?? "Soluna Developers",
        contractorName: settings?.contractorName ?? "Soluna Construction",
        privacyMd: settings?.privacyMd ?? "",
        termsMd: settings?.termsMd ?? "",
      }}
    />
  );
}
