import type { $Enums, Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit } from "../audit";
import { assertBuyerPortalReady } from "../buyer-config";
import {
  allowedBuyerTransitions,
  BUYER_TRANSITIONS,
  BUYER_DOCUMENT_STATUS_LABELS,
  caseStatusLabel,
  DOCUMENT_TYPE_LABELS,
  isTerminalCaseStatus,
  STAFF_REASON_REQUIRED_STATUSES,
  STAFF_TRANSITIONS,
  TERMINAL_CASE_STATUSES,
  type CaseStatus,
} from "../buyer-workflow";
import {
  buyerCaseRespondSchema,
  buyerCaseUpdateSchema,
  buyerDocumentReviewSchema,
  caseNoteSchema,
  caseSettingsSchema,
  caseTransitionSchema,
  documentRequestCreateSchema,
  documentRequestUpdateSchema,
  documentRequirementCreateSchema,
  documentRequirementUpdateSchema,
  paymentEvidenceSchema,
  paymentReviewSchema,
} from "../buyer-validators";
import { validateDocumentUpload, normalizeAllowedFormats } from "../buyer-file-validation";
import { encryptBuyerDocument } from "../buyer-security";
import { deleteBuyerDocument, storeBuyerDocument } from "../buyer-document-storage";
import type { Actor } from "../types";

type Db = Prisma.TransactionClient | typeof prisma;

export const SAFE_BUYER_DOCUMENT_SELECT = {
  id: true,
  reservationId: true,
  type: true,
  title: true,
  status: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  requestId: true,
  reviewNote: true,
  reviewedAt: true,
  createdAt: true,
} satisfies Prisma.BuyerDocumentSelect;

export const SAFE_BUYER_PAYMENT_SELECT = {
  id: true,
  label: true,
  amountUsd: true,
  status: true,
  receiptReference: true,
  reportedAt: true,
  verifiedAt: true,
  verifiedAmountUsd: true,
  reviewNote: true,
  createdAt: true,
  verifiedBy: { select: { name: true } },
  evidenceDocument: { select: { id: true, originalName: true, title: true } },
} satisfies Prisma.BuyerPaymentSelect;

const BUYER_VISIBLE_CASE_SELECT = {
  id: true,
  status: true,
  priceUsd: true,
  confirmedAmountUsd: true,
  currency: true,
  requestedAt: true,
  submittedAt: true,
  assignedToId: true,
  decisionReason: true,
  nextStep: true,
  paymentEvidenceEnabled: true,
  createdAt: true,
  updatedAt: true,
  residence: {
    select: {
      id: true,
      type: true,
      bedrooms: true,
      bathrooms: true,
      areaSqm: true,
      floorLabel: true,
      viewLabel: true,
      status: true,
      priceUsd: true,
      thumbnailUrl: true,
    },
  },
  documentRequests: {
    orderBy: { createdAt: "desc" as const },
    include: {
      documents: { select: SAFE_BUYER_DOCUMENT_SELECT, orderBy: { createdAt: "desc" as const } },
    },
  },
  documents: { select: SAFE_BUYER_DOCUMENT_SELECT, orderBy: { createdAt: "desc" as const } },
  notes: {
    where: { visibility: "BUYER" as const },
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      body: true,
      createdAt: true,
      authorUser: { select: { name: true, role: true } },
      authorBuyer: { select: { id: true } },
    },
  },
  statusHistory: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      reason: true,
      createdAt: true,
      changedByUser: { select: { name: true } },
      changedByBuyer: { select: { id: true } },
    },
  },
  payments: { orderBy: { createdAt: "desc" as const }, select: SAFE_BUYER_PAYMENT_SELECT },
} satisfies Prisma.BuyerReservationSelect;

export type TransitionActor =
  | { type: "STAFF"; user: Actor }
  | { type: "BUYER"; buyerId: string };

export interface TransitionParams {
  caseId: string;
  toStatus: CaseStatus;
  actor: TransitionActor;
  reason?: string | null;
  ipAddress?: string | null;
}

/**
 * Central purchase-case state machine. Buyers may only trigger the few edges
 * listed in BUYER_TRANSITIONS for their own case. Staff need the sales
 * permission and every transition is recorded in status history and audit.
 */
export async function transitionBuyerCaseTx(
  tx: Prisma.TransactionClient,
  params: TransitionParams
): Promise<{ id: string; status: CaseStatus; previousStatus: CaseStatus }> {
  const { caseId, toStatus, actor } = params;
  const reason = params.reason?.trim() || null;

  if (actor.type === "STAFF") assertPermission(actor.user, "manageBuyerReservations");

  const current = await tx.buyerReservation.findFirst({
    where:
      actor.type === "BUYER"
        ? { id: caseId, buyerId: actor.buyerId }
        : { id: caseId },
    include: { residence: { select: { id: true, status: true } } },
  });
  if (!current) throw new ApiError(404, "Buyer case not found.");
  const fromStatus = current.status as CaseStatus;
  if (fromStatus === toStatus) {
    throw new ApiError(409, `The case is already in status ${caseStatusLabel(toStatus)}.`);
  }

  if (actor.type === "BUYER") {
    const allowed = allowedBuyerTransitions(fromStatus);
    if (!allowed.includes(toStatus)) {
      throw new ApiError(
        409,
        `This status change is not allowed from ${caseStatusLabel(fromStatus)} to ${caseStatusLabel(toStatus)}.`
      );
    }
  } else {
    const allowed = STAFF_TRANSITIONS[fromStatus] ?? [];
    if (!allowed.includes(toStatus)) {
      throw new ApiError(
        409,
        `This status change is not allowed from ${caseStatusLabel(fromStatus)} to ${caseStatusLabel(toStatus)}.`
      );
    }
    if (STAFF_REASON_REQUIRED_STATUSES.includes(toStatus) && !reason) {
      throw new ApiError(422, `A reason is required to move a case to ${caseStatusLabel(toStatus)}.`);
    }
  }

  if (toStatus === "RESERVATION_IN_PROGRESS") {
    if (!current.residenceId) {
      throw new ApiError(422, "Select a residence of interest before starting the reservation.");
    }
    if (!current.residence || current.residence.status !== "AVAILABLE") {
      throw new ApiError(
        409,
        "The selected residence is not available. Confirm the residence interest and inventory before starting the reservation."
      );
    }
    const reserved = await tx.residence.updateMany({
      where: { id: current.residenceId, status: "AVAILABLE" },
      data: { status: "RESERVED" },
    });
    if (reserved.count !== 1) {
      throw new ApiError(409, "The residence changed status. Refresh and try again.");
    }
    if (actor.type === "STAFF") {
      await logAudit(tx, {
        actor: actor.user,
        entityType: "Residence",
        entityId: current.residenceId,
        action: "UPDATE",
        before: { status: "AVAILABLE" },
        after: { status: "RESERVED", reason: "Buyer case reservation started" },
        ipAddress: params.ipAddress ?? null,
      });
    }
  }

  // Legacy status side effects kept for existing records.
  if (toStatus === "AGREEMENT_READY") {
    const agreement = await tx.buyerDocument.findFirst({
      where: {
        reservationId: caseId,
        type: "AGREEMENT",
        status: "AVAILABLE",
        privateKey: { not: null },
      },
      select: { id: true },
    });
    if (!agreement) {
      throw new ApiError(409, "Upload the prepared agreement before marking it ready for the buyer.");
    }
  }
  if (toStatus === "APPROVED") {
    if (!current.residenceId) throw new ApiError(409, "This legacy request has no residence.");
    if (!current.residence || current.residence.status !== "AVAILABLE") {
      throw new ApiError(409, "The residence is no longer available. Review its inventory status before approving.");
    }
    const reserved = await tx.residence.updateMany({
      where: { id: current.residenceId, status: "AVAILABLE" },
      data: { status: "RESERVED" },
    });
    if (reserved.count !== 1) {
      throw new ApiError(409, "The residence is no longer available. Review its inventory status before approving.");
    }
    if (actor.type === "STAFF") {
      await logAudit(tx, {
        actor: actor.user,
        entityType: "Residence",
        entityId: current.residenceId,
        action: "UPDATE",
        before: { status: current.residence.status },
        after: { status: "RESERVED" },
        ipAddress: params.ipAddress ?? null,
      });
    }
  }
  if (toStatus === "CANCELLED") {
    const confirmedPayments = await tx.buyerPayment.count({
      where: { reservationId: caseId, status: "CONFIRMED" },
    });
    if (confirmedPayments > 0) {
      throw new ApiError(
        409,
        "A request with confirmed payments needs a separate finance review before cancellation."
      );
    }
  }
  if (toStatus === "COMPLETED" && current.confirmedAmountUsd < (current.priceUsd ?? 0)) {
    throw new ApiError(
      409,
      "A request cannot be completed until the full proposed amount is recorded as paid."
    );
  }
  if (toStatus === "COMPLETE") {
    const [openRequests, pendingPayments] = await Promise.all([
      tx.buyerDocumentRequest.count({
        where: { reservationId: caseId, status: { in: ["REQUESTED", "SUBMITTED", "NEEDS_ACTION"] } },
      }),
      tx.buyerPayment.count({ where: { reservationId: caseId, status: "PENDING" } }),
    ]);
    if (openRequests > 0) {
      throw new ApiError(409, "Finish or cancel open document requests before completing the case.");
    }
    if (pendingPayments > 0) {
      throw new ApiError(409, "Confirm or reject reported payments before completing the case.");
    }
  }
  if (toStatus === "PAYMENT_CONFIRMED") {
    const [confirmedPayments, pendingPayments] = await Promise.all([
      tx.buyerPayment.count({ where: { reservationId: caseId, status: "CONFIRMED" } }),
      tx.buyerPayment.count({ where: { reservationId: caseId, status: "PENDING" } }),
    ]);
    if (confirmedPayments < 1) {
      throw new ApiError(409, "Confirm a reported payment before marking the case Payment confirmed.");
    }
    if (pendingPayments > 0) {
      throw new ApiError(409, "Review all reported payments before marking the case Payment confirmed.");
    }
  }

  const data: Prisma.BuyerReservationUpdateManyMutationInput = { status: toStatus };
  if (toStatus === "SUBMITTED") data.submittedAt = new Date();
  if (toStatus === "SIGNED") data.agreementSignedAt = new Date();
  if (toStatus === "CANCELLED") data.cancelledAt = new Date();
  if (actor.type === "STAFF" && reason) data.decisionReason = reason;

  const updated = await tx.buyerReservation.updateMany({
    where: { id: caseId, status: fromStatus },
    data,
  });
  if (updated.count !== 1) throw new ApiError(409, "This case changed. Refresh and try again.");

  await tx.buyerCaseStatusHistory.create({
    data: {
      reservationId: caseId,
      fromStatus,
      toStatus,
      changedByUserId: actor.type === "STAFF" ? actor.user.id : null,
      changedByBuyerId: actor.type === "BUYER" ? actor.buyerId : null,
      reason: reason ?? null,
    },
  });
  await tx.buyerActivity.create({
    data: {
      buyerId: current.buyerId,
      action: "CASE_STATUS_UPDATED",
      entityType: "BuyerReservation",
      entityId: caseId,
      details: {
        from: fromStatus,
        to: toStatus,
        ...(actor.type === "STAFF" && reason ? { reason } : {}),
      },
      ipAddress: params.ipAddress ?? null,
    },
  });
  if (actor.type === "STAFF") {
    await logAudit(tx, {
      actor: actor.user,
      entityType: "BuyerReservation",
      entityId: caseId,
      action: "STATUS_CHANGE",
      before: { status: fromStatus },
      after: { status: toStatus, reason: reason ?? null },
      ipAddress: params.ipAddress ?? null,
    });
  }

  return { id: caseId, status: toStatus, previousStatus: fromStatus };
}

export async function transitionBuyerCase(params: TransitionParams) {
  return prisma.$transaction((tx) => transitionBuyerCaseTx(tx, params));
}

/** Staff transition route input. */
export async function staffTransitionBuyerCase(
  actor: Actor,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = caseTransitionSchema.parse(rawInput);
  return transitionBuyerCase({
    caseId,
    toStatus: input.status,
    actor: { type: "STAFF", user: actor },
    reason: input.reason,
    ipAddress: context.ip ?? null,
  });
}

// ---------------------------------------------------------------------------
// Buyer portal reads
// ---------------------------------------------------------------------------

export async function getBuyerPortalOverview(buyerId: string) {
  const buyer = await prisma.buyerAccount.findUnique({
    where: { id: buyerId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      country: true,
      emailVerifiedAt: true,
      twoFactorEnabled: true,
      createdAt: true,
    },
  });
  if (!buyer) throw new ApiError(404, "Buyer account not found.");

  const cases = await prisma.buyerReservation.findMany({
    where: { buyerId },
    orderBy: { createdAt: "desc" },
    select: BUYER_VISIBLE_CASE_SELECT,
  });
  const terminal = TERMINAL_CASE_STATUSES as string[];
  const currentCase = cases.find((item) => !terminal.includes(item.status)) ?? cases[0] ?? null;
  return { buyer, cases, currentCase };
}

export async function getBuyerCaseForBuyer(buyerId: string, caseId: string) {
  const buyerCase = await prisma.buyerReservation.findFirst({
    where: { id: caseId, buyerId },
    select: BUYER_VISIBLE_CASE_SELECT,
  });
  if (!buyerCase) throw new ApiError(404, "Buyer case not found.");
  return buyerCase;
}

export async function updateBuyerCaseForBuyer(
  buyerId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  const input = buyerCaseUpdateSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const buyer = await tx.buyerAccount.findUnique({
      where: { id: buyerId },
      select: { id: true, name: true, phone: true, country: true },
    });
    if (!buyer) throw new ApiError(404, "Buyer account not found.");
    const activeCase = await tx.buyerReservation.findFirst({
      where: { buyerId, status: { notIn: TERMINAL_CASE_STATUSES } },
      orderBy: { createdAt: "desc" },
    });
    if (!activeCase) {
      throw new ApiError(409, "There is no active case to update. Contact the MIRAI team for help.");
    }

    const nextName = (input.name ?? buyer.name).trim();
    const nextPhone =
      input.phone !== undefined ? (input.phone?.trim() || null) : buyer.phone;
    const nextCountry =
      input.country !== undefined ? (input.country?.trim() || null) : buyer.country;

    const profileChanged =
      input.name !== undefined || input.phone !== undefined || input.country !== undefined;
    if (profileChanged) {
      await tx.buyerAccount.update({
        where: { id: buyerId },
        data: { name: nextName, phone: nextPhone, country: nextCountry },
      });
    }

    const caseData: Prisma.BuyerReservationUpdateInput = {};
    if (input.residenceId !== undefined) {
      const locked = ["RESERVATION_IN_PROGRESS", "PAYMENT_EVIDENCE_SUBMITTED", "PAYMENT_CONFIRMED"];
      if (locked.includes(activeCase.status)) {
        throw new ApiError(409, "Contact the MIRAI team to change the residence after reservation work has started.");
      }
      if (input.residenceId === null) {
        caseData.residence = { disconnect: true };
        caseData.priceUsd = null;
      } else {
        const residence = await tx.residence.findUnique({
          where: { id: input.residenceId },
          select: { id: true, priceUsd: true },
        });
        if (!residence) throw new ApiError(422, "The selected residence was not found.");
        caseData.residence = { connect: { id: residence.id } };
        caseData.priceUsd = residence.priceUsd ?? null;
      }
    }
    if (Object.keys(caseData).length > 0) {
      await tx.buyerReservation.update({ where: { id: activeCase.id }, data: caseData });
    }

    let submitted = false;
    if (input.submit) {
      if (activeCase.status !== "DRAFT" && activeCase.status !== "MORE_INFO_NEEDED") {
        throw new ApiError(409, `A case in status ${caseStatusLabel(activeCase.status)} cannot be submitted again.`);
      }
      if (!nextName || nextName.length < 2 || !nextPhone || !nextCountry) {
        throw new ApiError(422, "Add your full name, phone number and country before submitting your case.");
      }
      await transitionBuyerCaseTx(tx, {
        caseId: activeCase.id,
        toStatus: "SUBMITTED",
        actor: { type: "BUYER", buyerId },
        reason: "Buyer submitted profile and case",
        ipAddress: context.ip ?? null,
      });
      submitted = true;
    }

    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: submitted ? "CASE_SUBMITTED" : "CASE_UPDATED",
        entityType: "BuyerReservation",
        entityId: activeCase.id,
        ipAddress: context.ip ?? null,
      },
    });

    return {
      caseId: activeCase.id,
      submitted,
      status: submitted ? "SUBMITTED" : activeCase.status,
      message: submitted
        ? "Your case was submitted. Status: Submitted."
        : "Profile and residence interest saved.",
    };
  });
}

export async function respondToBuyerCase(
  buyerId: string,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  const input = buyerCaseRespondSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const buyerCase = await tx.buyerReservation.findFirst({
      where: { id: caseId, buyerId },
      select: { id: true, status: true },
    });
    if (!buyerCase) throw new ApiError(404, "Buyer case not found.");
    if (isTerminalCaseStatus(buyerCase.status)) {
      throw new ApiError(409, "This case is closed. Contact the MIRAI team for help.");
    }
    const note = await tx.buyerCaseNote.create({
      data: {
        reservationId: caseId,
        authorBuyerId: buyerId,
        visibility: "BUYER",
        body: input.body,
      },
      select: { id: true, createdAt: true },
    });
    if (buyerCase.status === "MORE_INFO_NEEDED") {
      await transitionBuyerCaseTx(tx, {
        caseId,
        toStatus: "SUBMITTED",
        actor: { type: "BUYER", buyerId },
        reason: "Buyer responded to the information request",
        ipAddress: context.ip ?? null,
      });
    }
    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: "BUYER_RESPONDED",
        entityType: "BuyerReservation",
        entityId: caseId,
        details: { noteId: note.id },
        ipAddress: context.ip ?? null,
      },
    });
    return {
      message: "Your response was sent to the MIRAI team.",
      status: buyerCase.status === "MORE_INFO_NEEDED" ? "SUBMITTED" : buyerCase.status,
    };
  });
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

export async function uploadBuyerDocument(params: {
  buyerId: string;
  requestId?: string | null;
  type?: string | null;
  bytes: Buffer;
  filename: string;
  declaredMime?: string | null;
  ip?: string | null;
}) {
  assertBuyerPortalReady();

  let privateKey: string | null = null;
  try {
    return await prisma.$transaction(async (tx) => {
      const activeCase = await tx.buyerReservation.findFirst({
        where: { buyerId: params.buyerId, status: { notIn: TERMINAL_CASE_STATUSES } },
        orderBy: { createdAt: "desc" },
      });

      let request: Awaited<ReturnType<typeof tx.buyerDocumentRequest.findFirst>> = null;
      if (params.requestId) {
        request = await tx.buyerDocumentRequest.findFirst({
          where: { id: params.requestId, buyerId: params.buyerId },
        });
        if (!request) throw new ApiError(404, "Document request not found.");
        if (!["REQUESTED", "NEEDS_ACTION"].includes(request.status)) {
          throw new ApiError(409, "This document request was already submitted or closed.");
        }
      }
      if (!activeCase && !request) {
        throw new ApiError(409, "You need an active case before uploading documents.");
      }

      const caseId = request?.reservationId ?? activeCase?.id;
      if (!caseId) throw new ApiError(409, "You need an active case before uploading documents.");

      const type = request
        ? request.documentType
        : (() => {
            const allowed = ["IDENTITY", "PROOF_OF_ADDRESS", "PAYMENT_RECEIPT", "OTHER"] as const;
            if (!params.type || !allowed.includes(params.type as (typeof allowed)[number])) {
              throw new ApiError(422, "Choose a document type.");
            }
            return params.type as (typeof allowed)[number];
          })();

      const validated = validateDocumentUpload({
        bytes: params.bytes,
        filename: params.filename,
        declaredMime: params.declaredMime,
        maxSizeMb: request?.maxSizeMb ?? 10,
        allowedFormats: request?.allowedFormats ?? null,
      });

      const title = request?.title ?? DOCUMENT_TYPE_LABELS[type] ?? "Buyer document";
      privateKey = await storeBuyerDocument(encryptBuyerDocument(params.bytes));

      const created = await tx.buyerDocument.create({
        data: {
          buyerId: params.buyerId,
          reservationId: caseId,
          requestId: request?.id ?? null,
          type,
          title,
          status: "PENDING_REVIEW",
          originalName: validated.safeName,
          privateKey,
          mimeType: validated.mime,
          sizeBytes: validated.sizeBytes,
        },
        select: SAFE_BUYER_DOCUMENT_SELECT,
      });

      if (request) {
        await tx.buyerDocumentRequest.updateMany({
          where: { id: request.id, buyerId: params.buyerId, status: { in: ["REQUESTED", "NEEDS_ACTION"] } },
          data: { status: "SUBMITTED" },
        });
      }

      const caseRow = await tx.buyerReservation.findUnique({
        where: { id: caseId },
        select: { status: true },
      });
      if (request && caseRow?.status === "DOCUMENTS_REQUESTED") {
        const remaining = await tx.buyerDocumentRequest.count({
          where: { reservationId: caseId, status: "REQUESTED" },
        });
        if (remaining === 0) {
          await transitionBuyerCaseTx(tx, {
            caseId,
            toStatus: "AWAITING_REVIEW",
            actor: { type: "BUYER", buyerId: params.buyerId },
            reason: "Requested documents uploaded",
            ipAddress: params.ip ?? null,
          });
        }
      }

      await tx.buyerActivity.create({
        data: {
          buyerId: params.buyerId,
          action: "DOCUMENT_UPLOADED",
          entityType: "BuyerDocument",
          entityId: created.id,
          details: { type, sizeBytes: validated.sizeBytes, requestId: request?.id ?? null },
          ipAddress: params.ip ?? null,
        },
      });

      return {
        document: created,
        message: "Your document was uploaded securely. Status: Awaiting review.",
      };
    });
  } catch (error) {
    if (privateKey) {
      try {
        await deleteBuyerDocument(privateKey);
      } catch {
        // The database record was not created; an orphaned object is harmless.
      }
    }
    throw error;
  }
}

export async function reviewBuyerDocument(
  actor: Actor,
  documentId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = buyerDocumentReviewSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const current = await tx.buyerDocument.findUnique({
      where: { id: documentId },
      select: { id: true, buyerId: true, status: true, type: true, requestId: true },
    });
    if (!current) throw new ApiError(404, "Buyer document not found.");
    if (current.type === "AGREEMENT" && current.status === "AVAILABLE" && input.status !== "AVAILABLE") {
      throw new ApiError(409, "Agreement files shared by staff use their own availability status.");
    }
    const updated = await tx.buyerDocument.update({
      where: { id: documentId },
      data: {
        status: input.status,
        reviewNote: input.note?.trim() || null,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
      select: SAFE_BUYER_DOCUMENT_SELECT,
    });
    if (current.requestId && input.status !== "AVAILABLE") {
      await tx.buyerDocumentRequest.updateMany({
        where: { id: current.requestId },
        data: { status: input.status === "APPROVED" ? "APPROVED" : "NEEDS_ACTION" },
      });
    }
    await tx.buyerActivity.create({
      data: {
        buyerId: current.buyerId,
        action: "DOCUMENT_REVIEWED",
        entityType: "BuyerDocument",
        entityId: documentId,
        details: { type: current.type, from: current.status, to: input.status },
        ipAddress: context.ip ?? null,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerDocument",
      entityId: documentId,
      action: input.status === "APPROVED" ? "APPROVE" : "REVIEW",
      before: { status: current.status },
      after: { status: input.status, note: input.note?.trim() || null },
      ipAddress: context.ip ?? null,
    });
    return updated;
  });
}

// ---------------------------------------------------------------------------
// Staff document requests and requirement templates
// ---------------------------------------------------------------------------

export async function createDocumentRequest(
  actor: Actor,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = documentRequestCreateSchema.parse(rawInput);

  let template: {
    id: string;
    type: $Enums.BuyerDocumentType;
    title: string;
    reason: string;
    allowedFormats: string[];
    maxSizeMb: number;
    isActive: boolean;
  } | null = null;
  if (input.requirementId) {
    template = await prisma.buyerDocumentRequirement.findUnique({
      where: { id: input.requirementId },
      select: { id: true, type: true, title: true, reason: true, allowedFormats: true, maxSizeMb: true, isActive: true },
    });
    if (!template) throw new ApiError(404, "Document requirement template not found.");
    if (!template.isActive) throw new ApiError(422, "This document requirement template is inactive.");
  }

  const documentType = input.type ?? template?.type;
  const title = input.title ?? template?.title;
  const reason = input.reason ?? template?.reason;
  if (!documentType || !title || !reason) {
    throw new ApiError(422, "Choose a requirement template or supply the document type, title and reason.");
  }
  const allowedFormats = normalizeAllowedFormats(input.allowedFormats ?? template?.allowedFormats);
  const maxSizeMb = input.maxSizeMb ?? template?.maxSizeMb ?? 10;

  return prisma.$transaction(async (tx) => {
    const buyerCase = await tx.buyerReservation.findUnique({
      where: { id: caseId },
      select: { id: true, buyerId: true, status: true },
    });
    if (!buyerCase) throw new ApiError(404, "Buyer case not found.");
    if (isTerminalCaseStatus(buyerCase.status)) {
      throw new ApiError(409, "Closed cases cannot receive new document requests.");
    }

    const request = await tx.buyerDocumentRequest.create({
      data: {
        reservationId: caseId,
        buyerId: buyerCase.buyerId,
        requirementId: template?.id ?? null,
        documentType,
        title,
        reason,
        allowedFormats,
        maxSizeMb,
        staffNote: input.staffNote?.trim() || null,
        requestedById: actor.id,
        status: "REQUESTED",
      },
      include: { documents: { select: SAFE_BUYER_DOCUMENT_SELECT } },
    });

    if (buyerCase.status !== "DOCUMENTS_REQUESTED") {
      const transitionReason = `Document requested: ${title}`;
      if ((STAFF_TRANSITIONS[buyerCase.status as CaseStatus] ?? []).includes("DOCUMENTS_REQUESTED")) {
        await transitionBuyerCaseTx(tx, {
          caseId,
          toStatus: "DOCUMENTS_REQUESTED",
          actor: { type: "STAFF", user: actor },
          reason: transitionReason,
          ipAddress: context.ip ?? null,
        });
      }
    }

    await tx.buyerActivity.create({
      data: {
        buyerId: buyerCase.buyerId,
        action: "DOCUMENT_REQUESTED",
        entityType: "BuyerDocumentRequest",
        entityId: request.id,
        details: { title, maxSizeMb, allowedFormats },
        ipAddress: context.ip ?? null,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerDocumentRequest",
      entityId: request.id,
      action: "CREATE",
      after: { caseId, title, documentType, maxSizeMb, allowedFormats, requirementId: template?.id ?? null },
      ipAddress: context.ip ?? null,
    });
    return request;
  });
}

export async function cancelDocumentRequest(
  actor: Actor,
  caseId: string,
  requestId: string,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  documentRequestUpdateSchema.parse({ status: "CANCELLED" });
  return prisma.$transaction(async (tx) => {
    const current = await tx.buyerDocumentRequest.findFirst({
      where: { id: requestId, reservationId: caseId },
      select: { id: true, buyerId: true, status: true, title: true },
    });
    if (!current) throw new ApiError(404, "Document request not found.");
    if (current.status === "CANCELLED") throw new ApiError(409, "This request is already cancelled.");
    const updated = await tx.buyerDocumentRequest.update({
      where: { id: requestId },
      data: { status: "CANCELLED" },
      select: { id: true, status: true, updatedAt: true },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId: current.buyerId,
        action: "DOCUMENT_REQUEST_CANCELLED",
        entityType: "BuyerDocumentRequest",
        entityId: requestId,
        details: { title: current.title },
        ipAddress: context.ip ?? null,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerDocumentRequest",
      entityId: requestId,
      action: "UPDATE",
      before: { status: current.status },
      after: { status: "CANCELLED" },
      ipAddress: context.ip ?? null,
    });
    return updated;
  });
}

export async function listDocumentRequirements(includeInactive = true) {
  return prisma.buyerDocumentRequirement.findMany({
    where: includeInactive ? undefined : { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
}

export async function createDocumentRequirement(
  actor: Actor,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageDocumentRequirements");
  const input = documentRequirementCreateSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.buyerDocumentRequirement.findUnique({ where: { key: input.key }, select: { id: true } });
    if (existing) throw new ApiError(409, "A requirement with this key already exists.");
    const created = await tx.buyerDocumentRequirement.create({
      data: {
        key: input.key,
        type: input.type,
        title: input.title,
        reason: input.reason,
        allowedFormats: input.allowedFormats,
        maxSizeMb: input.maxSizeMb,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerDocumentRequirement",
      entityId: created.id,
      action: "CREATE",
      after: {
        key: created.key,
        type: created.type,
        title: created.title,
        maxSizeMb: created.maxSizeMb,
        allowedFormats: created.allowedFormats,
        isActive: created.isActive,
      },
      ipAddress: context.ip ?? null,
    });
    return created;
  });
}

export async function updateDocumentRequirement(
  actor: Actor,
  id: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageDocumentRequirements");
  const input = documentRequirementUpdateSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.buyerDocumentRequirement.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Document requirement template not found.");
    const updated = await tx.buyerDocumentRequirement.update({
      where: { id },
      data: {
        ...(input.key !== undefined ? { key: input.key } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.reason !== undefined ? { reason: input.reason } : {}),
        ...(input.allowedFormats !== undefined ? { allowedFormats: input.allowedFormats } : {}),
        ...(input.maxSizeMb !== undefined ? { maxSizeMb: input.maxSizeMb } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerDocumentRequirement",
      entityId: id,
      action: "UPDATE",
      before: {
        key: existing.key,
        title: existing.title,
        maxSizeMb: existing.maxSizeMb,
        allowedFormats: existing.allowedFormats,
        isActive: existing.isActive,
      },
      after: {
        key: updated.key,
        title: updated.title,
        maxSizeMb: updated.maxSizeMb,
        allowedFormats: updated.allowedFormats,
        isActive: updated.isActive,
      },
      ipAddress: context.ip ?? null,
    });
    return updated;
  });
}

export async function deleteDocumentRequirement(
  actor: Actor,
  id: string,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageDocumentRequirements");
  return prisma.$transaction(async (tx) => {
    const existing = await tx.buyerDocumentRequirement.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Document requirement template not found.");
    await tx.buyerDocumentRequirement.delete({ where: { id } });
    await logAudit(tx, {
      actor,
      entityType: "BuyerDocumentRequirement",
      entityId: id,
      action: "DELETE",
      before: { key: existing.key, title: existing.title },
      ipAddress: context.ip ?? null,
    });
    return { id };
  });
}

// ---------------------------------------------------------------------------
// Payment evidence and reconciliation
// ---------------------------------------------------------------------------

export async function submitPaymentEvidence(
  buyerId: string,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertBuyerPortalReady();
  const input = paymentEvidenceSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const buyerCase = await tx.buyerReservation.findFirst({
      where: { id: caseId, buyerId },
      select: {
        id: true,
        status: true,
        priceUsd: true,
        paymentEvidenceEnabled: true,
      },
    });
    if (!buyerCase) throw new ApiError(404, "Buyer case not found.");
    if (!buyerCase.paymentEvidenceEnabled) {
      throw new ApiError(403, "Payment evidence is not enabled for this case. Wait for staff instructions.");
    }
    const allowedStatuses: CaseStatus[] = [
      "APPROVED_TO_PROCEED",
      "RESERVATION_IN_PROGRESS",
      "PAYMENT_EVIDENCE_SUBMITTED",
      "APPROVED",
      "PAYMENT_IN_PROGRESS",
    ];
    if (!allowedStatuses.includes(buyerCase.status as CaseStatus)) {
      throw new ApiError(409, "Payment evidence cannot be submitted at this stage of your case.");
    }

    let documentId: string | null = null;
    if (input.documentId) {
      const document = await tx.buyerDocument.findFirst({
        where: { id: input.documentId, buyerId },
        select: { id: true, type: true, privateKey: true },
      });
      if (!document || !document.privateKey) {
        throw new ApiError(422, "Choose a receipt document uploaded to your account.");
      }
      if (!["PAYMENT_RECEIPT", "OTHER"].includes(document.type)) {
        throw new ApiError(422, "Choose a payment receipt or supporting document.");
      }
      const linked = await tx.buyerPayment.findUnique({
        where: { evidenceDocumentId: document.id },
        select: { id: true },
      });
      if (linked) throw new ApiError(409, "This document is already attached to another payment report.");
      documentId = document.id;
    }

    const totals = await tx.buyerPayment.aggregate({
      where: { reservationId: caseId, status: { in: ["PENDING", "CONFIRMED"] } },
      _sum: { amountUsd: true },
    });
    const reportedTotal = totals._sum.amountUsd ?? 0;
    if (buyerCase.priceUsd !== null && reportedTotal + input.amountUsd > buyerCase.priceUsd) {
      throw new ApiError(422, "The reported amount cannot exceed the residence price.");
    }

    const payment = await tx.buyerPayment.create({
      data: {
        reservationId: caseId,
        label: input.note?.trim() || "Buyer-reported payment",
        amountUsd: input.amountUsd,
        status: "PENDING",
        receiptReference: input.receiptReference?.trim() || null,
        reportedAt: new Date(),
        evidenceDocumentId: documentId,
      },
      select: SAFE_BUYER_PAYMENT_SELECT,
    });

    if (buyerCase.status !== "PAYMENT_EVIDENCE_SUBMITTED") {
      await transitionBuyerCaseTx(tx, {
        caseId,
        toStatus: "PAYMENT_EVIDENCE_SUBMITTED",
        actor: { type: "BUYER", buyerId },
        reason: "Buyer submitted payment evidence",
        ipAddress: context.ip ?? null,
      });
    }
    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: "PAYMENT_EVIDENCE_SUBMITTED",
        entityType: "BuyerPayment",
        entityId: payment.id,
        details: { amountUsd: input.amountUsd, hasDocument: Boolean(documentId) },
        ipAddress: context.ip ?? null,
      },
    });

    return {
      payment,
      message:
        "Payment reported. This does not confirm payment. Staff must verify the receipt before it is recorded as received.",
    };
  });
}

export async function reviewBuyerPayment(
  actor: Actor,
  paymentId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = paymentReviewSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const payment = await tx.buyerPayment.findUnique({
      where: { id: paymentId },
      include: {
        reservation: {
          select: { id: true, buyerId: true, status: true, priceUsd: true },
        },
      },
    });
    if (!payment) throw new ApiError(404, "Reported payment not found.");
    if (payment.status !== "PENDING") {
      throw new ApiError(409, "Only a payment reported by the buyer and awaiting review can be reviewed.");
    }
    const now = new Date();

    if (input.action === "CONFIRM") {
      const amount = input.verifiedAmountUsd ?? payment.amountUsd;
      if (payment.reservation.priceUsd !== null) {
        const confirmedRows = await tx.buyerPayment.findMany({
          where: { reservationId: payment.reservationId, status: "CONFIRMED" },
          select: { verifiedAmountUsd: true, amountUsd: true },
        });
        const confirmedTotal = confirmedRows.reduce(
          (sum, item) => sum + (item.verifiedAmountUsd ?? item.amountUsd),
          0
        );
        if (confirmedTotal + amount > payment.reservation.priceUsd) {
          throw new ApiError(422, "Confirmed payments cannot exceed the residence price.");
        }
      }

      const updatedCount = await tx.buyerPayment.updateMany({
        where: { id: paymentId, status: "PENDING" },
        data: {
          status: "CONFIRMED",
          verifiedById: actor.id,
          verifiedAt: now,
          paidAt: now,
          verifiedAmountUsd: amount,
          receiptReference: input.receiptReference?.trim() || payment.receiptReference,
          reviewNote: input.reason?.trim() || "Receipt verified by staff.",
        },
      });
      if (updatedCount.count !== 1) throw new ApiError(409, "This payment changed. Refresh and try again.");

      await tx.buyerReservation.update({
        where: { id: payment.reservationId },
        data: { confirmedAmountUsd: { increment: amount } },
      });

      const pendingOther = await tx.buyerPayment.count({
        where: { reservationId: payment.reservationId, status: "PENDING" },
      });
      const currentStatus = payment.reservation.status as CaseStatus;
      if (pendingOther === 0 && currentStatus !== "PAYMENT_CONFIRMED") {
        const allowed = STAFF_TRANSITIONS[currentStatus] ?? [];
        if (allowed.includes("PAYMENT_CONFIRMED")) {
          await transitionBuyerCaseTx(tx, {
            caseId: payment.reservationId,
            toStatus: "PAYMENT_CONFIRMED",
            actor: { type: "STAFF", user: actor },
            reason: "Payment confirmed after staff reconciliation",
            ipAddress: context.ip ?? null,
          });
        }
      }

      await tx.buyerActivity.create({
        data: {
          buyerId: payment.reservation.buyerId,
          action: "PAYMENT_CONFIRMED",
          entityType: "BuyerPayment",
          entityId: paymentId,
          details: { amountUsd: amount },
          ipAddress: context.ip ?? null,
        },
      });
      await logAudit(tx, {
        actor,
        entityType: "BuyerPayment",
        entityId: paymentId,
        action: "CONFIRM",
        before: { status: "PENDING", amountUsd: payment.amountUsd },
        after: {
          status: "CONFIRMED",
          verifiedAmountUsd: amount,
          verifiedById: actor.id,
          receiptReference: input.receiptReference?.trim() || payment.receiptReference,
        },
        ipAddress: context.ip ?? null,
      });
      return {
        id: paymentId,
        reservationId: payment.reservationId,
        status: "CONFIRMED" as const,
        verifiedAmountUsd: amount,
        message: "Payment confirmed by staff and recorded in the case.",
      };
    }

    const reason = input.reason?.trim();
    if (!reason) throw new ApiError(422, "Explain why the reported payment was rejected.");
    const updatedCount = await tx.buyerPayment.updateMany({
      where: { id: paymentId, status: "PENDING" },
      data: {
        status: "REJECTED",
        verifiedById: actor.id,
        verifiedAt: now,
        reviewNote: reason,
      },
    });
    if (updatedCount.count !== 1) throw new ApiError(409, "This payment changed. Refresh and try again.");

    const currentStatus = payment.reservation.status as CaseStatus;
    if ((STAFF_TRANSITIONS[currentStatus] ?? []).includes("MORE_INFO_NEEDED")) {
      await transitionBuyerCaseTx(tx, {
        caseId: payment.reservationId,
        toStatus: "MORE_INFO_NEEDED",
        actor: { type: "STAFF", user: actor },
        reason: `Payment evidence rejected: ${reason}`,
        ipAddress: context.ip ?? null,
      });
    } else {
      await tx.buyerCaseNote.create({
        data: {
          reservationId: payment.reservationId,
          authorUserId: actor.id,
          visibility: "BUYER",
          body: `Payment evidence could not be confirmed: ${reason}`,
        },
      });
    }
    await tx.buyerActivity.create({
      data: {
        buyerId: payment.reservation.buyerId,
        action: "PAYMENT_EVIDENCE_REJECTED",
        entityType: "BuyerPayment",
        entityId: paymentId,
        details: { reason },
        ipAddress: context.ip ?? null,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerPayment",
      entityId: paymentId,
      action: "REJECT",
      before: { status: "PENDING", amountUsd: payment.amountUsd },
      after: { status: "REJECTED", reason },
      ipAddress: context.ip ?? null,
    });
    return {
      id: paymentId,
      reservationId: payment.reservationId,
      status: "REJECTED" as const,
      message: "Reported payment rejected. The buyer can see your reason and submit new evidence.",
    };
  });
}

// ---------------------------------------------------------------------------
// Staff case queue, detail, assignment, notes
// ---------------------------------------------------------------------------

export interface BuyerCaseListParams {
  q?: string;
  status?: string;
  queue?: string;
  assignedToId?: string;
  page?: number;
  pageSize?: number;
}

function caseQueueWhere(queue: string | undefined, q: string, assignedToId: string): Prisma.BuyerReservationWhereInput {
  const and: Prisma.BuyerReservationWhereInput[] = [];
  if (q) {
    and.push({
      OR: [
        { id: { contains: q, mode: "insensitive" } },
        { residenceId: { contains: q, mode: "insensitive" } },
        { buyer: { name: { contains: q, mode: "insensitive" } } },
        { buyer: { email: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  if (assignedToId === "unassigned") and.push({ assignedToId: null });
  else if (assignedToId) and.push({ assignedToId });

  if (queue === "registrations") and.push({ status: { in: ["DRAFT", "SUBMITTED"] } });
  else if (queue === "review") and.push({ status: "AWAITING_REVIEW" });
  else if (queue === "documents") {
    and.push({
      OR: [
        { status: "DOCUMENTS_REQUESTED" },
        { documentRequests: { some: { status: { in: ["REQUESTED", "SUBMITTED", "NEEDS_ACTION"] } } } },
        { documents: { some: { status: "PENDING_REVIEW" } } },
      ],
    });
  } else if (queue === "payments") {
    and.push({
      OR: [
        { status: "PAYMENT_EVIDENCE_SUBMITTED" },
        { payments: { some: { status: "PENDING" } } },
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

export async function listBuyerCasesForAdmin(
  actor: Actor,
  params: BuyerCaseListParams = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const q = (params.q ?? "").trim().slice(0, 100);
  const assignedToId = (params.assignedToId ?? "").trim();
  const page = Math.max(1, Number.isFinite(params.page) ? Math.floor(params.page ?? 1) : 1);
  const pageSize = Math.min(50, Math.max(1, Number.isFinite(params.pageSize) ? Math.floor(params.pageSize ?? 10) : 10));

  const where: Prisma.BuyerReservationWhereInput = {
    ...caseQueueWhere(params.queue, q, assignedToId),
    ...(params.status ? { status: params.status as Prisma.EnumBuyerReservationStatusFilter["equals"] } : {}),
  };

  const [total, cases, counts, staff, requirements] = await Promise.all([
    prisma.buyerReservation.count({ where }),
    prisma.buyerReservation.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        status: true,
        priceUsd: true,
        confirmedAmountUsd: true,
        decisionReason: true,
        nextStep: true,
        paymentEvidenceEnabled: true,
        assignedToId: true,
        createdAt: true,
        updatedAt: true,
        buyer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            country: true,
            emailVerifiedAt: true,
            twoFactorEnabled: true,
          },
        },
        residence: { select: { id: true, floorLabel: true, bedrooms: true, status: true, priceUsd: true } },
        assignedTo: { select: { id: true, name: true } },
        documentRequests: {
          select: { id: true, status: true, title: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
        documents: { select: { id: true, status: true, type: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" } },
        payments: { select: { id: true, status: true, amountUsd: true, createdAt: true }, orderBy: { createdAt: "desc" } },
        statusHistory: {
          select: { id: true, fromStatus: true, toStatus: true, reason: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    }),
    Promise.all([
      prisma.buyerReservation.count({ where: {} }),
      prisma.buyerReservation.count({ where: caseQueueWhere("registrations", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("review", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("documents", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("payments", "", "") }),
    ]),
    prisma.user.findMany({
      where: { isActive: true, role: { in: ["SUPER_ADMIN", "SALES_MANAGER"] } },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: "asc" },
    }),
    listDocumentRequirements(true),
  ]);

  return {
    cases,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    counts: {
      all: counts[0],
      registrations: counts[1],
      review: counts[2],
      documents: counts[3],
      payments: counts[4],
    },
    staff,
    requirements,
  };
}

export async function getBuyerCaseForAdmin(actor: Actor, caseId: string) {
  assertPermission(actor, "manageBuyerReservations");
  const buyerCase = await prisma.buyerReservation.findUnique({
    where: { id: caseId },
    include: {
      buyer: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          country: true,
          emailVerifiedAt: true,
          twoFactorEnabled: true,
          createdAt: true,
        },
      },
      residence: {
        select: { id: true, type: true, bedrooms: true, floorLabel: true, viewLabel: true, status: true, priceUsd: true },
      },
      assignedTo: { select: { id: true, name: true } },
      documents: {
        orderBy: { createdAt: "desc" },
        select: {
          ...SAFE_BUYER_DOCUMENT_SELECT,
          reviewedBy: { select: { name: true } },
          request: { select: { id: true, title: true } },
        },
      },
      documentRequests: {
        orderBy: { createdAt: "desc" },
        include: {
          requestedBy: { select: { name: true } },
          documents: { select: SAFE_BUYER_DOCUMENT_SELECT, orderBy: { createdAt: "desc" } },
        },
      },
      notes: {
        orderBy: { createdAt: "desc" },
        include: {
          authorUser: { select: { name: true, role: true } },
          authorBuyer: { select: { name: true } },
        },
      },
      statusHistory: {
        orderBy: { createdAt: "desc" },
        include: {
          changedByUser: { select: { name: true, role: true } },
          changedByBuyer: { select: { name: true } },
        },
      },
      payments: {
        orderBy: { createdAt: "desc" },
        include: {
          verifiedBy: { select: { name: true } },
          recordedBy: { select: { name: true } },
          evidenceDocument: { select: { id: true, originalName: true, title: true } },
        },
      },
    },
  });
  if (!buyerCase) throw new ApiError(404, "Buyer case not found.");
  return buyerCase;
}

export async function updateBuyerCaseSettings(
  actor: Actor,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = caseSettingsSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const current = await tx.buyerReservation.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        buyerId: true,
        status: true,
        assignedToId: true,
        nextStep: true,
        paymentEvidenceEnabled: true,
      },
    });
    if (!current) throw new ApiError(404, "Buyer case not found.");

    if (input.assignedToId !== undefined && input.assignedToId !== null) {
      const staff = await tx.user.findUnique({
        where: { id: input.assignedToId },
        select: { id: true, isActive: true, role: true },
      });
      if (!staff || !staff.isActive || !["SUPER_ADMIN", "SALES_MANAGER"].includes(staff.role)) {
        throw new ApiError(422, "Assign cases only to an active sales manager or super admin.");
      }
    }
    if (input.paymentEvidenceEnabled === true) {
      const allowed: CaseStatus[] = [
        "APPROVED_TO_PROCEED",
        "RESERVATION_IN_PROGRESS",
        "PAYMENT_EVIDENCE_SUBMITTED",
        "PAYMENT_CONFIRMED",
        "APPROVED",
        "PAYMENT_IN_PROGRESS",
      ];
      if (!allowed.includes(current.status as CaseStatus)) {
        throw new ApiError(409, "Move the case to Approved to proceed before enabling payment evidence.");
      }
    }
    if (input.paymentEvidenceEnabled !== undefined && isTerminalCaseStatus(current.status)) {
      throw new ApiError(409, "Closed cases cannot be changed.");
    }

    const updated = await tx.buyerReservation.update({
      where: { id: caseId },
      data: {
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId } : {}),
        ...(input.paymentEvidenceEnabled !== undefined
          ? { paymentEvidenceEnabled: input.paymentEvidenceEnabled }
          : {}),
        ...(input.nextStep !== undefined ? { nextStep: input.nextStep?.trim() || null } : {}),
      },
      select: {
        id: true,
        assignedToId: true,
        paymentEvidenceEnabled: true,
        nextStep: true,
      },
    });
    if (input.nextStep !== undefined) {
      await tx.buyerActivity.create({
        data: {
          buyerId: current.buyerId,
          action: "NEXT_STEP_UPDATED",
          entityType: "BuyerReservation",
          entityId: caseId,
          ipAddress: context.ip ?? null,
        },
      });
    }
    await logAudit(tx, {
      actor,
      entityType: "BuyerReservation",
      entityId: caseId,
      action: "UPDATE",
      before: {
        assignedToId: current.assignedToId,
        paymentEvidenceEnabled: current.paymentEvidenceEnabled,
        nextStep: current.nextStep,
      },
      after: {
        assignedToId: updated.assignedToId,
        paymentEvidenceEnabled: updated.paymentEvidenceEnabled,
        nextStep: updated.nextStep,
      },
      ipAddress: context.ip ?? null,
    });
    return updated;
  });
}

export async function addCaseNote(
  actor: Actor,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = caseNoteSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const current = await tx.buyerReservation.findUnique({
      where: { id: caseId },
      select: { id: true, buyerId: true },
    });
    if (!current) throw new ApiError(404, "Buyer case not found.");
    const note = await tx.buyerCaseNote.create({
      data: {
        reservationId: caseId,
        authorUserId: actor.id,
        visibility: input.visibility,
        body: input.body,
      },
      select: { id: true, visibility: true, body: true, createdAt: true },
    });
    if (input.visibility === "BUYER") {
      await tx.buyerActivity.create({
        data: {
          buyerId: current.buyerId,
          action: "MESSAGE_FROM_STAFF",
          entityType: "BuyerReservation",
          entityId: caseId,
          details: { noteId: note.id },
          ipAddress: context.ip ?? null,
        },
      });
    }
    await logAudit(tx, {
      actor,
      entityType: "BuyerCaseNote",
      entityId: note.id,
      action: "CREATE",
      after: { reservationId: caseId, visibility: input.visibility },
      ipAddress: context.ip ?? null,
    });
    return note;
  });
}

export const BUYER_CASE_LABEL_MAP = BUYER_DOCUMENT_STATUS_LABELS;
export const BUYER_CASE_TRANSITION_MAP = BUYER_TRANSITIONS;
