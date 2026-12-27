import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit, snapshot } from "../audit";
import { revalidateTags } from "../cache";
import { haversineMeters } from "../geo";
import {
  amenityUpdateSchema,
  buyingContentSchema,
  faqInputSchema,
  faqsSaveSchema,
  legalSaveSchema,
  milestonesSaveSchema,
  poiSchema,
  poiUpdateSchema,
} from "../validators";
import { CACHE_TAGS, type Actor } from "../types";
import type { ServiceMeta } from "./residences";

// ---------------------------------------------------------------------------
// Payment plan
// ---------------------------------------------------------------------------

/** Replace the payment plan. The rows must total exactly 100% (enforced by Zod). */
export async function saveMilestones(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const { milestones } = milestonesSaveSchema.parse(rawInput);

  const existing = await prisma.paymentMilestone.findMany({ orderBy: { orderIndex: "asc" } });
  const existingIds = new Set(existing.map((m) => m.id));
  for (const row of milestones) {
    if (row.id && !existingIds.has(row.id)) {
      throw new ApiError(422, "A milestone row no longer exists. Reload the page.");
    }
  }
  const incomingIds = new Set(milestones.map((m) => m.id).filter(Boolean) as string[]);
  const removedIds = existing.filter((m) => !incomingIds.has(m.id)).map((m) => m.id);

  const saved = await prisma.$transaction(async (tx) => {
    if (removedIds.length > 0) {
      await tx.paymentMilestone.deleteMany({ where: { id: { in: removedIds } } });
    }
    const rows = [];
    for (let i = 0; i < milestones.length; i++) {
      const row = milestones[i];
      const data = {
        orderIndex: i + 1,
        percentage: row.percentage,
        title: row.title,
        subtitle: row.subtitle,
      };
      rows.push(
        row.id
          ? await tx.paymentMilestone.update({ where: { id: row.id }, data })
          : await tx.paymentMilestone.create({ data })
      );
    }
    await logAudit(tx, {
      actor,
      entityType: "PaymentMilestone",
      entityId: "plan",
      action: "UPDATE",
      before: { milestones: existing.map((m) => snapshot(m)) },
      after: { milestones: rows.map((m) => snapshot(m)) },
      ipAddress: meta.ip ?? null,
    });
    return rows;
  });

  await revalidateTags([CACHE_TAGS.buying]);
  return saved;
}

// ---------------------------------------------------------------------------
// Buying copy: handover label, 5 steps, reserving & buying-from-abroad blocks
// ---------------------------------------------------------------------------

export async function saveBuyingContent(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const input = buyingContentSchema.parse(rawInput);

  const existing = await prisma.siteSettings.findUnique({ where: { id: "default" } });
  if (!existing) throw new ApiError(404, "Site settings are not initialised. Run the seed.");

  const before = {
    handoverLabel: existing.handoverLabel,
    buyingSteps: existing.buyingSteps,
    reservingCopy: existing.reservingCopy,
    buyingAbroadCopy: existing.buyingAbroadCopy,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({
      where: { id: "default" },
      data: {
        handoverLabel: input.handoverLabel,
        buyingSteps: input.buyingSteps as unknown as Prisma.InputJsonValue,
        reservingCopy: input.reservingCopy,
        buyingAbroadCopy: input.buyingAbroadCopy,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "SiteSettings",
      entityId: "buying",
      action: "UPDATE",
      before,
      after: {
        handoverLabel: row.handoverLabel,
        buyingSteps: row.buyingSteps,
        reservingCopy: row.reservingCopy,
        buyingAbroadCopy: row.buyingAbroadCopy,
      },
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.buying, CACHE_TAGS.settings]);
  return updated;
}

// ---------------------------------------------------------------------------
// FAQs
// ---------------------------------------------------------------------------

export async function createFaq(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const input = faqInputSchema.parse(rawInput);

  const last = await prisma.faqItem.aggregate({ _max: { orderIndex: true } });
  const created = await prisma.faqItem.create({
    data: {
      orderIndex: (last._max.orderIndex ?? -1) + 1,
      question: input.question,
      answer: input.answer,
      isPublished: input.isPublished,
    },
  });

  await logAudit(prisma, {
    actor,
    entityType: "FaqItem",
    entityId: created.id,
    action: "CREATE",
    after: snapshot(created),
    ipAddress: meta.ip ?? null,
  });
  await revalidateTags([CACHE_TAGS.buying]);
  return created;
}

/** Save question text, answers, published flags and order for the FAQ list. */
export async function saveFaqs(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const { faqs } = faqsSaveSchema.parse(rawInput);

  const existing = await prisma.faqItem.findMany({ orderBy: { orderIndex: "asc" } });
  const existingIds = new Set(existing.map((f) => f.id));
  for (const row of faqs) {
    if (row.id && !existingIds.has(row.id)) {
      throw new ApiError(422, "An FAQ no longer exists. Reload the page.");
    }
  }

  const saved = await prisma.$transaction(async (tx) => {
    const rows = [];
    for (let i = 0; i < faqs.length; i++) {
      const row = faqs[i];
      const data = {
        orderIndex: i + 1,
        question: row.question,
        answer: row.answer,
        isPublished: row.isPublished,
      };
      rows.push(row.id ? await tx.faqItem.update({ where: { id: row.id }, data }) : await tx.faqItem.create({ data }));
    }
    await logAudit(tx, {
      actor,
      entityType: "FaqItem",
      entityId: "list",
      action: "UPDATE",
      before: { faqs: existing.map((f) => snapshot(f)) },
      after: { faqs: rows.map((f) => snapshot(f)) },
      ipAddress: meta.ip ?? null,
    });
    return rows;
  });

  await revalidateTags([CACHE_TAGS.buying]);
  return saved;
}

export async function deleteFaq(actor: Actor, id: string, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const existing = await prisma.faqItem.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "FAQ not found.");

  await prisma.$transaction(async (tx) => {
    await tx.faqItem.delete({ where: { id } });
    await logAudit(tx, {
      actor,
      entityType: "FaqItem",
      entityId: id,
      action: "DELETE",
      before: snapshot(existing),
      ipAddress: meta.ip ?? null,
    });
  });

  await revalidateTags([CACHE_TAGS.buying]);
  return { id };
}

// ---------------------------------------------------------------------------
// Location & POIs
// ---------------------------------------------------------------------------

async function siteCoords(): Promise<{ lat: number; lng: number }> {
  const settings = await prisma.siteSettings.findUnique({ where: { id: "default" } });
  return { lat: settings?.siteLat ?? -1.9448, lng: settings?.siteLng ?? 30.0886 };
}

export async function createPoi(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const input = poiSchema.parse(rawInput);
  const site = await siteCoords();
  const distanceMeters = haversineMeters(site.lat, site.lng, input.lat, input.lng);

  const last = await prisma.poi.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.poi.create({
    data: {
      name: input.name,
      category: input.category,
      lat: input.lat,
      lng: input.lng,
      distanceMeters,
      driveMinutes: input.driveMinutes,
      sortOrder: input.sortOrder ?? (last._max.sortOrder ?? -1) + 1,
    },
  });

  await logAudit(prisma, {
    actor,
    entityType: "Poi",
    entityId: created.id,
    action: "CREATE",
    after: snapshot(created),
    ipAddress: meta.ip ?? null,
  });
  await revalidateTags([CACHE_TAGS.location]);
  return created;
}

export async function updatePoi(actor: Actor, id: string, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const input = poiUpdateSchema.parse(rawInput);

  const existing = await prisma.poi.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Point of interest not found.");

  const site = await siteCoords();
  const lat = input.lat ?? existing.lat;
  const lng = input.lng ?? existing.lng;

  const data: Prisma.PoiUncheckedUpdateInput = {
    // Always recompute from coordinates so distances never go stale.
    distanceMeters: haversineMeters(site.lat, site.lng, lat, lng),
  };
  if (input.name !== undefined) data.name = input.name;
  if (input.category !== undefined) data.category = input.category;
  if (input.lat !== undefined) data.lat = input.lat;
  if (input.lng !== undefined) data.lng = input.lng;
  if (input.driveMinutes !== undefined) data.driveMinutes = input.driveMinutes;
  if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

  const before = snapshot(existing);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.poi.update({ where: { id }, data });
    await logAudit(tx, {
      actor,
      entityType: "Poi",
      entityId: id,
      action: "UPDATE",
      before,
      after: snapshot(row),
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.location]);
  return updated;
}

export async function deletePoi(actor: Actor, id: string, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const existing = await prisma.poi.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Point of interest not found.");

  await prisma.$transaction(async (tx) => {
    await tx.poi.delete({ where: { id } });
    await logAudit(tx, {
      actor,
      entityType: "Poi",
      entityId: id,
      action: "DELETE",
      before: snapshot(existing),
      ipAddress: meta.ip ?? null,
    });
  });

  await revalidateTags([CACHE_TAGS.location]);
  return { id };
}

// ---------------------------------------------------------------------------
// Amenities bento
// ---------------------------------------------------------------------------

export async function saveAmenity(
  actor: Actor,
  id: string,
  rawInput: unknown,
  meta: ServiceMeta = {}
) {
  assertPermission(actor, "editContent");
  const input = amenityUpdateSchema.parse(rawInput);

  const existing = await prisma.amenityItem.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Amenity tile not found.");

  const data: Prisma.AmenityItemUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.subtitle !== undefined) data.subtitle = input.subtitle;
  if (input.imageUrl !== undefined) data.imageUrl = input.imageUrl;

  const before = snapshot(existing);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.amenityItem.update({ where: { id }, data });
    await logAudit(tx, {
      actor,
      entityType: "AmenityItem",
      entityId: id,
      action: "UPDATE",
      before,
      after: snapshot(row),
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.amenities]);
  return updated;
}

// ---------------------------------------------------------------------------
// Developer & legal pages
// ---------------------------------------------------------------------------

export async function saveLegal(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "editContent");
  const input = legalSaveSchema.parse(rawInput);

  const existing = await prisma.siteSettings.findUnique({ where: { id: "default" } });
  if (!existing) throw new ApiError(404, "Site settings are not initialised. Run the seed.");

  const before = {
    privacyMd: existing.privacyMd,
    termsMd: existing.termsMd,
    developerName: existing.developerName,
    contractorName: existing.contractorName,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.update({ where: { id: "default" }, data: input });
    await logAudit(tx, {
      actor,
      entityType: "SiteSettings",
      entityId: "legal",
      action: "UPDATE",
      before,
      after: { privacyMd: row.privacyMd, termsMd: row.termsMd, developerName: row.developerName, contractorName: row.contractorName },
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.settings, CACHE_TAGS.buying]);
  return updated;
}
