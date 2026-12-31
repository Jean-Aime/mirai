import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit, snapshot } from "../audit";
import { revalidateTags } from "../cache";
import { RESIDENCE_PRICE_FLOOR, residenceUpdateSchema } from "../validators";
import { CACHE_TAGS, type Actor, type UnitStatus } from "../types";

export interface ServiceMeta {
  ip?: string | null;
}

/**
 * Update a residence. Enforces:
 * - SALES_MANAGER / SUPER_ADMIN may edit pricing and status; CONTENT_EDITOR and
 *   VIEWER get 403.
 * - Structural fields (id, type, floor, floorLabel, columnSlot, meshNodeName)
 *   require SUPER_ADMIN.
 * - An AVAILABLE unit must keep a price of at least $50,000.
 * - Every mutation writes an AuditLog row and revalidates the "residences" tag.
 */
export async function updateResidence(
  actor: Actor,
  id: string,
  rawInput: unknown,
  meta: ServiceMeta = {}
) {
  assertPermission(actor, "editResidences");
  const input = residenceUpdateSchema.parse(rawInput);

  const existing = await prisma.residence.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, `Unit "${id}" was not found.`);

  if (input.status !== undefined) {
    const buyerCommitment = await prisma.buyerReservation.findFirst({
      where: {
        residenceId: id,
        status: {
          in: [
            "RESERVATION_IN_PROGRESS",
            "PAYMENT_EVIDENCE_SUBMITTED",
            "PAYMENT_CONFIRMED",
            "COMPLETE",
            "APPROVED",
            "PAYMENT_IN_PROGRESS",
            "PAYMENT_SENT",
            "COMPLETED",
          ],
        },
      },
      select: { id: true },
    });
    if (buyerCommitment && input.status !== "RESERVED" && input.status !== "SOLD") {
      throw new ApiError(409, "This residence has an approved buyer request and cannot be reopened or reassigned.");
    }
  }

  const structuralChanges: string[] = [];
  if (input.id !== undefined && input.id !== existing.id) structuralChanges.push("id");
  if (input.type !== undefined && input.type !== existing.type) structuralChanges.push("type");
  if (input.floor !== undefined && input.floor !== existing.floor) structuralChanges.push("floor");
  if (input.floorLabel !== undefined && input.floorLabel !== existing.floorLabel)
    structuralChanges.push("floorLabel");
  if (input.columnSlot !== undefined && input.columnSlot !== existing.columnSlot)
    structuralChanges.push("columnSlot");
  if (input.meshNodeName !== undefined && input.meshNodeName !== existing.meshNodeName)
    structuralChanges.push("meshNodeName");

  if (structuralChanges.length > 0) {
    assertPermission(actor, "editStructural");
  }

  const nextStatus: UnitStatus = input.status ?? existing.status;
  const nextPrice = input.priceUsd !== undefined ? input.priceUsd : existing.priceUsd;

  if (
    nextStatus === "AVAILABLE" &&
    (nextPrice === null || nextPrice === undefined || !Number.isInteger(nextPrice) || nextPrice < RESIDENCE_PRICE_FLOOR)
  ) {
    throw new ApiError(
      422,
      `Available units need a price of at least $${RESIDENCE_PRICE_FLOOR.toLocaleString("en-US")}. Set a price before marking this unit Available.`
    );
  }
  if (input.priceUsd !== undefined && input.priceUsd !== null && input.priceUsd < RESIDENCE_PRICE_FLOOR) {
    throw new ApiError(422, `Price must be at least $${RESIDENCE_PRICE_FLOOR.toLocaleString("en-US")}.`);
  }

  const newId = input.id ?? id;
  if (newId !== id) {
    const clash = await prisma.residence.findUnique({ where: { id: newId }, select: { id: true } });
    if (clash) throw new ApiError(409, `Unit code "${newId}" is already in use.`);
  }

  if (input.linkedEnquiryId) {
    const lead = await prisma.enquiry.findUnique({
      where: { id: input.linkedEnquiryId },
      select: { id: true },
    });
    if (!lead) throw new ApiError(422, "The linked enquiry lead was not found.");
  }

  const data: Prisma.ResidenceUncheckedUpdateInput = {};
  if (input.status !== undefined) data.status = input.status;
  if (input.priceUsd !== undefined) data.priceUsd = input.priceUsd;
  if (input.aspect !== undefined) data.aspect = input.aspect;
  if (input.viewLabel !== undefined) data.viewLabel = input.viewLabel;
  if (input.bedrooms !== undefined) data.bedrooms = input.bedrooms;
  if (input.bathrooms !== undefined) data.bathrooms = input.bathrooms;
  if (input.areaSqm !== undefined) data.areaSqm = input.areaSqm;
  if (input.thumbnailUrl !== undefined) data.thumbnailUrl = input.thumbnailUrl;
  if (input.floorPlanUrl !== undefined) data.floorPlanUrl = input.floorPlanUrl;
  if (input.internalNotes !== undefined) data.internalNotes = input.internalNotes;
  if (input.linkedEnquiryId !== undefined) data.linkedEnquiryId = input.linkedEnquiryId;

  if (input.reservationExpiresAt !== undefined) {
    data.reservationExpiresAt = input.reservationExpiresAt ? new Date(input.reservationExpiresAt) : null;
  } else if (input.status !== undefined && input.status !== "RESERVED" && input.status !== "BOOKED") {
    data.reservationExpiresAt = null;
  }

  if (newId !== id) data.id = newId;
  if (input.type !== undefined && input.type !== existing.type) data.type = input.type;
  if (input.floor !== undefined && input.floor !== existing.floor) data.floor = input.floor;
  if (input.floorLabel !== undefined && input.floorLabel !== existing.floorLabel)
    data.floorLabel = input.floorLabel;
  if (input.columnSlot !== undefined && input.columnSlot !== existing.columnSlot)
    data.columnSlot = input.columnSlot;
  if (input.meshNodeName !== undefined && input.meshNodeName !== existing.meshNodeName)
    data.meshNodeName = input.meshNodeName;

  const before = snapshot(existing);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.residence.update({ where: { id }, data });
    await logAudit(tx, {
      actor,
      entityType: "Residence",
      entityId: row.id,
      action: "UPDATE",
      before,
      after: snapshot(row),
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.residences, CACHE_TAGS.buying]);
  return updated;
}

/** Delete a residence. SUPER_ADMIN only. */
export async function deleteResidence(actor: Actor, id: string, meta: ServiceMeta = {}) {
  assertPermission(actor, "deleteResidence");
  const existing = await prisma.residence.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, `Unit "${id}" was not found.`);
  const buyerHistory = await prisma.buyerReservation.findFirst({
    where: { residenceId: id },
    select: { id: true },
  });
  if (buyerHistory) {
    throw new ApiError(409, "A residence with buyer request history cannot be deleted.");
  }

  const before = snapshot(existing);
  await prisma.$transaction(async (tx) => {
    await tx.residence.delete({ where: { id } });
    await logAudit(tx, {
      actor,
      entityType: "Residence",
      entityId: id,
      action: "DELETE",
      before,
      ipAddress: meta.ip ?? null,
    });
  });

  await revalidateTags([CACHE_TAGS.residences, CACHE_TAGS.buying]);
  return { id };
}
