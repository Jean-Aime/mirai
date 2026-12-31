import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { prisma } from "@/lib/prisma";
import { BuyerRegisterForm } from "@/components/buyer/BuyerRegisterForm";

export const metadata = { title: "Register" };
export const dynamic = "force-dynamic";

export default async function BuyerRegisterPage() {
  const config = getBuyerPortalConfig();
  const residences = await prisma.residence.findMany({
    where: { status: "AVAILABLE", priceUsd: { not: null } },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true, bedrooms: true, floorLabel: true, viewLabel: true, priceUsd: true },
  });
  return (
    <BuyerRegisterForm
      enabled={config.ready}
      configIssues={config.issues}
      residences={residences
        .filter((residence): residence is typeof residence & { priceUsd: number } => residence.priceUsd !== null)
        .map((residence) => ({
          id: residence.id,
          label: `${residence.bedrooms} bed · ${residence.floorLabel} · ${residence.viewLabel}`,
          priceUsd: residence.priceUsd,
        }))}
    />
  );
}
