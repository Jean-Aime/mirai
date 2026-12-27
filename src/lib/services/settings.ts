import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit, snapshot } from "../audit";
import { revalidateTags } from "../cache";
import { haversineMeters } from "../geo";
import { settingsSchema } from "../validators";
import { CACHE_TAGS, type Actor } from "../types";
import type { ServiceMeta } from "./residences";

/**
 * Save site identity and contact settings (SUPER_ADMIN only). When the site
 * coordinates change, every POI distance is recomputed so lists and the map
 * never drift apart.
 */
export async function saveSettings(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editSettings");
  const input = settingsSchema.parse(rawInput);

  const existing = await prisma.siteSettings.findUnique({ where: { id: "default" } });
  if (!existing) throw new ApiError(404, "Site settings are not initialised. Run the seed.");

  const coordsChanged = input.siteLat !== existing.siteLat || input.siteLng !== existing.siteLng;
  const before = snapshot(existing);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({
      where: { id: "default" },
      data: {
        ...input,
        buyingSteps: input.buyingSteps as unknown as Prisma.InputJsonValue,
      },
    });

    if (coordsChanged) {
      const pois = await tx.poi.findMany();
      for (const poi of pois) {
        const distanceMeters = haversineMeters(input.siteLat, input.siteLng, poi.lat, poi.lng);
        if (distanceMeters !== poi.distanceMeters) {
          await tx.poi.update({ where: { id: poi.id }, data: { distanceMeters } });
        }
      }
    }

    await logAudit(tx, {
      actor,
      entityType: "SiteSettings",
      entityId: "default",
      action: "UPDATE",
      before,
      after: snapshot(row),
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.settings, CACHE_TAGS.location, CACHE_TAGS.buying]);
  return updated;
}
