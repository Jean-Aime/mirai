import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit, snapshot } from "../audit";
import { revalidateTags } from "../cache";
import { enquiryCreateSchema, enquiryUpdateSchema } from "../validators";
import { CACHE_TAGS, type Actor, type CallNote } from "../types";
import type { ServiceMeta } from "./residences";

/** Public enquiry intake (POST /api/enquire). Rate limiting happens in the route. */
export async function createEnquiry(
  rawInput: unknown,
  ctx: { sourcePath?: string } = {}
): Promise<{ id: string | null; spam: boolean }> {
  const input = enquiryCreateSchema.parse(rawInput);

  // Honeypot field filled in by bots: pretend success, store nothing.
  if (input.company) return { id: null, spam: true };

  let unitId: string | null = input.unitId ?? null;
  if (unitId) {
    const unit = await prisma.residence.findUnique({ where: { id: unitId }, select: { id: true } });
    if (!unit) unitId = null;
  }

  const created = await prisma.enquiry.create({
    data: {
      intent: input.intent,
      crmStatus: "NEW",
      fullName: input.fullName,
      email: input.email.toLowerCase(),
      phone: input.phone,
      preferredDate: input.preferredDate ?? null,
      timeOfDay: input.timeOfDay ?? null,
      reachBy: input.reachBy ?? null,
      notes: input.notes ?? null,
      unitId,
      sourcePath: (input.sourcePath || ctx.sourcePath || "/enquire").slice(0, 200),
    },
  });

  await revalidateTags([CACHE_TAGS.enquiries]);
  return { id: created.id, spam: false };
}

/**
 * CRM update from the admin panel: stage, assignment, call notes and viewing
 * confirmations / reschedules. SUPER_ADMIN and SALES_MANAGER only.
 */
export async function updateEnquiry(
  actor: Actor,
  id: string,
  rawInput: unknown,
  meta: ServiceMeta = {}
) {
  assertPermission(actor, "manageEnquiries");
  const input = enquiryUpdateSchema.parse(rawInput);

  const existing = await prisma.enquiry.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Lead not found.");

  const data: Prisma.EnquiryUncheckedUpdateInput = {};

  if (input.crmStatus) data.crmStatus = input.crmStatus;

  if (input.assignedToId !== undefined) {
    if (input.assignedToId) {
      const agent = await prisma.user.findUnique({
        where: { id: input.assignedToId },
        select: { id: true, isActive: true },
      });
      if (!agent || !agent.isActive) throw new ApiError(422, "The selected sales agent was not found.");
    }
    data.assignedToId = input.assignedToId;
  }

  if (input.addNote) {
    const notes: CallNote[] = Array.isArray(existing.internalNotes)
      ? [...(existing.internalNotes as unknown as CallNote[])]
      : [];
    notes.push({
      at: new Date().toISOString(),
      by: `${actor.name} (${actor.role})`,
      text: input.addNote,
    });
    data.internalNotes = notes as unknown as Prisma.InputJsonValue;
  }

  if (input.confirmViewing) {
    data.viewingConfirmedAt = existing.viewingConfirmedAt ?? new Date();
    if (!input.crmStatus) data.crmStatus = "VIEWING_SCHEDULED";
  }

  if (input.reschedule) {
    data.preferredDate = input.reschedule.preferredDate;
    data.timeOfDay = input.reschedule.timeOfDay;
    data.viewingConfirmedAt = null;
    if (!input.crmStatus) data.crmStatus = "VIEWING_SCHEDULED";
  }

  const before = snapshot(existing);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.enquiry.update({ where: { id }, data });
    if (row.crmStatus !== "RESERVATION_DISCUSSED") {
      const invitation = await tx.buyerInvitation.findFirst({
        where: { enquiryId: id, acceptedAt: null, revokedAt: null },
        select: { id: true },
      });
      if (invitation) {
        const revoked = await tx.buyerInvitation.updateMany({
          where: { id: invitation.id, acceptedAt: null, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        if (revoked.count === 1) {
          await logAudit(tx, {
            actor,
            entityType: "BuyerInvitation",
            entityId: invitation.id,
            action: "REVOKE",
            after: { reason: "CRM lead is no longer qualified for buyer portal access." },
            ipAddress: meta.ip ?? null,
          });
        }
      }
    }
    await logAudit(tx, {
      actor,
      entityType: "Enquiry",
      entityId: id,
      action: "UPDATE",
      before,
      after: snapshot(row),
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  await revalidateTags([CACHE_TAGS.enquiries]);
  return updated;
}
