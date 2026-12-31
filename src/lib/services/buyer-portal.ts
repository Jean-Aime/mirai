import type { Prisma } from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit } from "../audit";
import { assertBuyerPortalReady } from "../buyer-config";
import {
  allowedBuyerTransitions,
  BUYER_DOCUMENT_STATUS_LABELS,
  caseStatusLabel,
  isTerminalCaseStatus,
  STAFF_REASON_REQUIRED_STATUSES,
  STAFF_TRANSITIONS,
  type CaseStatus,
} from "../buyer-workflow";
import {
  agreementSignSchema,
  agreementTemplateDraftSchema,
  buyerProfileSchema,
  caseNoteSchema,
  caseSettingsSchema,
  commitmentLetterSchema,
  kycDocumentTypeSchema,
  kycReviewSchema,
  legalDocumentCreateSchema,
  legalDocumentUpdateSchema,
  paymentProofMetaSchema,
  paymentProofReviewSchema,
  residenceChangeSchema,
  staffTransitionSchema,
} from "../buyer-validators";
import {
  KYC_DOCUMENT_FORMATS,
  validateDocumentUpload,
} from "../buyer-file-validation";
import {
  createBuyerCode,
  createBuyerEmailOtp,
  decodeSignaturePng,
  decryptBuyerDocument,
  encryptBuyerDocument,
  hashBuyerCommitmentCode,
} from "../buyer-security";
import {
  deleteBuyerDocument,
  readBuyerDocument,
  storeBuyerDocument,
} from "../buyer-document-storage";
import { sendBuyerEmail } from "../email";
import {
  DEFAULT_COMPANY_NAME,
  DEFAULT_INSTRUMENT,
  DEFAULT_PURPOSE_OF_FUNDS,
  assertAgreementConfigured,
  assertLetterGenerationAllowed,
  formatPdfDate,
  formatUsd,
  getProgramReadiness,
  getProgramSettings,
  renderAgreementText,
} from "../buyer-program";
import {
  generateAgreementPdf,
  generateCommitmentLetterPdf,
  protectPdfWithPassword,
} from "../buyer-pdf";
import type { Actor } from "../types";

export type Db = Prisma.TransactionClient | typeof prisma;

const COMMITMENT_CODE_TTL_MS = 30 * 60 * 1000;
const DOCUMENT_MAX_MB = 10;

export interface CommitmentLetterSnapshot {
  reference: string;
  generatedAt: string;
  draft: boolean;
  company: {
    name: string;
    registration: string;
    address: string;
    contact: string;
    signatoryName: string;
    signatoryTitle: string;
    sealText: string;
  };
  bank: {
    beneficiaryName: string;
    bankName: string;
    accountNumber: string;
    swiftCode: string;
    routingNumber: string;
    referenceMemo: string;
  };
  investor: {
    firstName: string;
    lastName: string;
    fullName: string;
    nationality: string;
    documentType: string;
    idNumber: string;
  };
  instrument: string;
  committedAmountUsd: number;
  currency: string;
  agreementDate: string;
  expectedFundingDate: string;
  purposeOfFunds: string;
  residenceId: string | null;
}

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
  isFinal: true,
  sha256: true,
  createdAt: true,
} satisfies Prisma.BuyerDocumentSelect;

export const SAFE_BUYER_PAYMENT_SELECT = {
  id: true,
  label: true,
  amountUsd: true,
  status: true,
  receiptReference: true,
  paidAt: true,
  reportedAt: true,
  verifiedAt: true,
  verifiedAmountUsd: true,
  reviewNote: true,
  createdAt: true,
  verifiedBy: { select: { name: true } },
  evidenceDocument: { select: { id: true, originalName: true, title: true, status: true } },
} satisfies Prisma.BuyerPaymentSelect;

const BUYER_VISIBLE_CASE_SELECT = {
  id: true,
  residenceId: true,
  status: true,
  priceUsd: true,
  confirmedAmountUsd: true,
  agreementSnapshot: true,
  currency: true,
  requestedAt: true,
  submittedAt: true,
  agreementSignedAt: true,
  agreementSignerName: true,
  agreementVersion: true,
  agreementStatus: true,
  agreementTemplateVersion: true,
  agreementTemplateId: true,
  legalAcceptedAt: true,
  kycSkippedAt: true,
  kycCompletedAt: true,
  commitmentLetter: true,
  commitmentLetterReference: true,
  commitmentLetterGeneratedAt: true,
  commitmentLetterVersion: true,
  paymentProofUploadedAt: true,
  completedAt: true,
  assignedToId: true,
  decisionReason: true,
  nextStep: true,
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
  documents: {
    orderBy: { createdAt: "asc" as const },
    select: SAFE_BUYER_DOCUMENT_SELECT,
  },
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

export type BuyerVisibleCase = Prisma.BuyerReservationGetPayload<{
  select: typeof BUYER_VISIBLE_CASE_SELECT;
}>;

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

function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "your email";
  return `${local.slice(0, 1)}***@${domain}`;
}

async function storeEncrypted(plain: Buffer): Promise<string> {
  return storeBuyerDocument(encryptBuyerDocument(plain));
}

async function readEncrypted(key: string): Promise<Buffer> {
  const stored = await readBuyerDocument(key);
  return decryptBuyerDocument(stored);
}

async function deleteStoredKeys(keys: string[]): Promise<void> {
  for (const key of keys) {
    try {
      await deleteBuyerDocument(key);
    } catch {
      // The database change rolled back; an orphaned blob is harmless.
    }
  }
}

async function generateUniqueBuyerCode(tx: Db): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = createBuyerCode();
    const clash = await tx.buyerAccount.findUnique({ where: { buyerCode: code }, select: { id: true } });
    if (!clash) return code;
  }
  throw new ApiError(500, "A Buyer ID could not be generated. Please try again.");
}

async function nextCommitmentReference(tx: Db): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const reference = `MCC-${randomBytes(4).toString("hex").toUpperCase()}`;
    const clash = await tx.buyerReservation.findUnique({
      where: { commitmentLetterReference: reference },
      select: { id: true },
    });
    if (!clash) return reference;
  }
  throw new ApiError(500, "A commitment-letter reference could not be generated. Please try again.");
}

const OPEN_PAYMENT_STATUSES = ["PENDING", "SUBMITTED", "UNDER_REVIEW"] as const;

async function resolveAgreementTemplate(db: Db, settings: { agreementTemplate: string }) {
  const published = await db.buyerAgreementTemplate.findFirst({
    where: { status: "PUBLISHED" },
    orderBy: { version: "desc" },
    select: { id: true, version: true, body: true },
  });
  if (published) return published;
  return { id: null, version: null, body: settings.agreementTemplate };
}

async function activeLegalDocuments(db: Db, now = new Date()) {
  return db.buyerLegalDocument.findMany({
    where: {
      isActive: true,
      OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

async function outstandingLegalDocuments(
  db: Db,
  buyerCase: { id: string; legalAcceptedAt: Date | null },
  policy: string,
  now = new Date()
) {
  if (!buyerCase.legalAcceptedAt || policy !== "ON_UPDATE") return [];
  const active = await activeLegalDocuments(db, now);
  if (active.length === 0) return [];
  const acknowledgements = await db.buyerLegalAcknowledgement.findMany({
    where: { reservationId: buyerCase.id },
    select: { legalDocumentId: true, documentVersion: true },
  });
  const acknowledged = new Set(
    acknowledgements.map((item) => `${item.legalDocumentId}:${item.documentVersion}`)
  );
  return active.filter((document) => !acknowledged.has(`${document.id}:${document.version}`));
}

// ---------------------------------------------------------------------------
// 9-stage state machine
// ---------------------------------------------------------------------------

export async function transitionBuyerCaseTx(
  tx: Prisma.TransactionClient,
  params: TransitionParams
): Promise<{ id: string; status: CaseStatus; previousStatus: CaseStatus }> {
  const { caseId, toStatus, actor } = params;
  const reason = params.reason?.trim() || null;

  if (actor.type === "STAFF") assertPermission(actor.user, "manageBuyerReservations");

  const current = await tx.buyerReservation.findFirst({
    where:
      actor.type === "BUYER" ? { id: caseId, buyerId: actor.buyerId } : { id: caseId },
    include: {
      residence: { select: { id: true, status: true } },
      buyer: { select: { emailVerifiedAt: true } },
    },
  });
  if (!current) throw new ApiError(404, "Buyer application not found.");
  const fromStatus = current.status as CaseStatus;
  if (fromStatus === toStatus) {
    throw new ApiError(409, `The application is already in status ${caseStatusLabel(toStatus)}.`);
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
      throw new ApiError(422, `A reason is required to move an application to ${caseStatusLabel(toStatus)}.`);
    }
  }

  // Guard: legal documents read.
  if (toStatus === "LEGAL_READ") {
    if (!current.legalAcceptedAt) {
      throw new ApiError(409, "Confirm that you read the legal documents first.");
    }
  }

  // Guard: KYC stage complete.
  if (toStatus === "KYC_COMPLETED") {
    if (!current.kycCompletedAt) {
      throw new ApiError(409, "Upload a KYC document or skip KYC before continuing.");
    }
  }

  // Guard: agreement must exist before review or approval.
  if (toStatus === "AWAITING_REVIEW" || toStatus === "APPROVED") {
    if (!current.agreementSignedAt || !current.agreementSignatureKey || !current.agreementSnapshot) {
      throw new ApiError(409, "The buyer must sign the reservation agreement before this step.");
    }
  }

  let reserveResidence = false;
  if (toStatus === "APPROVED") {
    if (!current.residenceId || !current.residence) {
      throw new ApiError(422, "The buyer must select a residence before approval.");
    }
    // Returning from Payment sent (payment proof needs action) keeps the
    // residence this application already reserved. Other paths must reserve
    // an available residence now.
    if (fromStatus !== "PAYMENT_SENT") {
      if (current.residence.status !== "AVAILABLE") {
        throw new ApiError(
          409,
          "The selected residence is not available. Check residence inventory before approving."
        );
      }
      reserveResidence = true;
    }
    if (actor.type === "STAFF") {
      if (!current.buyer.emailVerifiedAt) {
        throw new ApiError(422, "The buyer must verify their email address before approval.");
      }
      if (!current.legalAcceptedAt) {
        throw new ApiError(422, "The buyer must confirm that they read the legal documents before approval.");
      }
      const settings = await getProgramSettings();
      const outstandingLegal = await outstandingLegalDocuments(tx, current, settings.legalReackPolicy);
      if (outstandingLegal.length > 0) {
        throw new ApiError(
          422,
          "The buyer must re-confirm the updated legal documents before approval. Ask the buyer to review and confirm them in the portal."
        );
      }
      if (settings.kycRequiredBeforeApproval) {
        const approvedKyc = await tx.buyerDocument.count({
          where: { reservationId: caseId, type: "KYC", status: "APPROVED" },
        });
        if (approvedKyc < 1) {
          throw new ApiError(
            422,
            "KYC approval is required before this commitment can be approved. Review and approve the buyer's KYC document first."
          );
        }
      }
    }
  }

  if (reserveResidence && current.residenceId) {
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
        after: { status: "RESERVED", reason: "Commitment approved for buyer" },
        ipAddress: params.ipAddress ?? null,
      });
    }
  }

  // Release the residence when an approved application is sent back, rejected or closed.
  const releaseResidence =
    actor.type === "STAFF" &&
    ((toStatus === "CHANGES_REQUESTED" && fromStatus === "APPROVED") ||
      ((toStatus === "REJECTED" || toStatus === "CLOSED") &&
        (fromStatus === "APPROVED" || fromStatus === "PAYMENT_SENT")));
  if (releaseResidence && current.residenceId) {
    const released = await tx.residence.updateMany({
      where: { id: current.residenceId, status: "RESERVED" },
      data: { status: "AVAILABLE" },
    });
    if (released.count === 1) {
      await logAudit(tx, {
        actor: actor.user,
        entityType: "Residence",
        entityId: current.residenceId,
        action: "UPDATE",
        before: { status: "RESERVED" },
        after: { status: "AVAILABLE", reason: `Buyer application ${toStatus.toLowerCase()}` },
        ipAddress: params.ipAddress ?? null,
      });
    }
  }

  // Payment proof must exist and be open before "Payment sent".
  if (toStatus === "PAYMENT_SENT") {
    const pendingProof = await tx.buyerPayment.findFirst({
      where: {
        reservationId: caseId,
        status: { in: [...OPEN_PAYMENT_STATUSES] },
        evidenceDocumentId: { not: null },
      },
      select: { id: true },
    });
    if (!pendingProof) {
      throw new ApiError(409, "Upload your payment proof before moving to Payment sent.");
    }
  }

  // Complete only after staff confirmed the committed amount.
  if (toStatus === "COMPLETE") {
    const [confirmed, pending] = await Promise.all([
      tx.buyerPayment.findMany({
        where: { reservationId: caseId, status: "CONFIRMED" },
        select: { amountUsd: true, verifiedAmountUsd: true },
      }),
      tx.buyerPayment.count({
        where: { reservationId: caseId, status: { in: [...OPEN_PAYMENT_STATUSES] } },
      }),
    ]);
    const confirmedTotal = confirmed.reduce(
      (sum, item) => sum + (item.verifiedAmountUsd ?? item.amountUsd),
      0
    );
    if (current.priceUsd === null || confirmedTotal < current.priceUsd) {
      throw new ApiError(
        409,
        "Confirm the buyer's payment proof for the committed amount before completing the commitment."
      );
    }
    if (pending > 0) {
      throw new ApiError(409, "Review all reported payments before completing the commitment.");
    }
  }

  if (toStatus === "REJECTED" || toStatus === "CLOSED") {
    await tx.buyerPayment.updateMany({
      where: { reservationId: caseId, status: { in: [...OPEN_PAYMENT_STATUSES] } },
      data: {
        status: "REJECTED",
        reviewNote: `Application ${toStatus.toLowerCase()} by staff.`,
        verifiedById: actor.type === "STAFF" ? actor.user.id : null,
        verifiedAt: new Date(),
      },
    });
  }

  const data: Prisma.BuyerReservationUpdateManyMutationInput = { status: toStatus };
  if (toStatus === "AWAITING_REVIEW") data.submittedAt = new Date();
  if (toStatus === "CLOSED") data.cancelledAt = new Date();
  if (toStatus === "COMPLETE") data.completedAt = new Date();
  if (toStatus === "KYC_COMPLETED" && !current.agreementSignedAt) {
    data.agreementStatus = "PENDING_BUYER_SIGNATURE";
  }
  if (toStatus === "REJECTED" || toStatus === "CLOSED") {
    data.agreementStatus = "CANCELLED";
  }
  if (actor.type === "STAFF") {
    if (reason) data.decisionReason = reason;
    if (toStatus === "APPROVED" && !reason) {
      data.decisionReason = "Your commitment has been approved. The amount and residence are locked.";
    }
    if (toStatus === "COMPLETE" && !reason) {
      data.decisionReason = "Payment confirmed. Your commitment is complete.";
    }
  }

  const updated = await tx.buyerReservation.updateMany({
    where: { id: caseId, status: fromStatus },
    data,
  });
  if (updated.count !== 1) throw new ApiError(409, "This application changed. Refresh and try again.");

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
      action: "APPLICATION_STATUS_UPDATED",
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

/** Staff generic status update (approve, request changes, reject, close, ...). */
export async function staffTransitionBuyerCase(
  actor: Actor,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = staffTransitionSchema.parse(rawInput);
  return transitionBuyerCase({
    caseId,
    toStatus: input.status,
    actor: { type: "STAFF", user: actor },
    reason: input.reason,
    ipAddress: context.ip ?? null,
  });
}

// ---------------------------------------------------------------------------
// Buyer portal reads and profile
// ---------------------------------------------------------------------------

export async function getBuyerPortalOverview(buyerId: string) {
  const buyer = await prisma.buyerAccount.findUnique({
    where: { id: buyerId },
    select: {
      id: true,
      name: true,
      firstName: true,
      lastName: true,
      buyerCode: true,
      source: true,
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
  const currentCase = cases.find((item) => !isTerminalCaseStatus(item.status)) ?? cases[0] ?? null;
  return { buyer, cases, currentCase };
}

export async function getBuyerCaseForBuyer(buyerId: string, caseId: string) {
  const buyerCase = await prisma.buyerReservation.findFirst({
    where: { id: caseId, buyerId },
    select: BUYER_VISIBLE_CASE_SELECT,
  });
  if (!buyerCase) throw new ApiError(404, "Buyer application not found.");
  return buyerCase;
}

async function activeCaseForBuyer(tx: Db, buyerId: string) {
  const activeCase = await tx.buyerReservation.findFirst({
    where: { buyerId, status: { notIn: ["COMPLETE", "REJECTED", "CLOSED", "COMPLETED", "CANCELLED"] } },
    orderBy: { createdAt: "desc" },
  });
  if (!activeCase) {
    throw new ApiError(409, "There is no active application to update. Contact the MIRAI team for help.");
  }
  return activeCase;
}

export async function updateBuyerProfile(
  buyerId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  const input = buyerProfileSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const buyer = await tx.buyerAccount.findUnique({ where: { id: buyerId }, select: { id: true } });
    if (!buyer) throw new ApiError(404, "Buyer account not found.");
    const fullName = `${input.firstName} ${input.lastName}`.trim();
    await tx.buyerAccount.update({
      where: { id: buyerId },
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        name: fullName,
        phone: input.phone?.trim() || null,
        country: input.country?.trim() || null,
      },
    });
    await tx.buyerActivity.create({
      data: { buyerId, action: "PROFILE_UPDATED", ipAddress: context.ip ?? null },
    });
    return { message: "Profile updated." };
  });
}

// ---------------------------------------------------------------------------
// Stage 3–5: legal documents, KYC and agreement signing
// ---------------------------------------------------------------------------

export async function getLegalAcknowledgementState(buyerId: string) {
  const settings = await getProgramSettings();
  const buyerCase = await prisma.buyerReservation.findFirst({
    where: { buyerId, status: { notIn: ["COMPLETE", "REJECTED", "CLOSED", "COMPLETED", "CANCELLED"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true, legalAcceptedAt: true },
  });
  const active = await activeLegalDocuments(prisma);
  const acknowledgements = buyerCase
    ? await prisma.buyerLegalAcknowledgement.findMany({
        where: { reservationId: buyerCase.id },
        select: { legalDocumentId: true, documentVersion: true, acknowledgedAt: true },
      })
    : [];
  const acknowledged = new Map(
    acknowledgements.map((item) => [`${item.legalDocumentId}:${item.documentVersion}`, item.acknowledgedAt])
  );
  const documents = active.map((document) => {
    const acknowledgedAt = acknowledged.get(`${document.id}:${document.version}`) ?? null;
    return {
      id: document.id,
      title: document.title,
      category: document.category,
      version: document.version,
      effectiveAt: document.effectiveAt,
      acknowledged: Boolean(acknowledgedAt),
      acknowledgedAt,
    };
  });
  const outstanding = documents.filter((document) => !document.acknowledged).map((document) => document.id);
  return {
    policy: settings.legalReackPolicy,
    acceptedAt: buyerCase?.legalAcceptedAt ?? null,
    requiresReack: Boolean(buyerCase?.legalAcceptedAt) && settings.legalReackPolicy === "ON_UPDATE" && outstanding.length > 0,
    outstandingDocumentIds: outstanding,
    documents,
  };
}

export async function acceptLegalDocuments(
  buyerId: string,
  context: { ip?: string | null; documentIds?: string[] } = {}
) {
  return prisma.$transaction(async (tx) => {
    const buyerCase = await activeCaseForBuyer(tx, buyerId);
    if (buyerCase.status === "REGISTERED") {
      throw new ApiError(409, "Verify your email address before continuing.");
    }
    const allowedStatuses: CaseStatus[] = [
      "PLEDGE_CREATED",
      "LEGAL_READ",
      "KYC_COMPLETED",
      "AWAITING_REVIEW",
      "CHANGES_REQUESTED",
    ];
    if (!allowedStatuses.includes(buyerCase.status)) {
      throw new ApiError(409, "The legal documents can be confirmed at this stage only.");
    }
    const settings = await getProgramSettings();
    const now = new Date();
    const active = await activeLegalDocuments(tx, now);
    if (active.length < 1) {
      throw new ApiError(
        409,
        "MIRAI staff have not published the legal documents yet. Please try again later or contact the team."
      );
    }
    if (context.documentIds) {
      const submitted = new Set(context.documentIds);
      if (active.some((document) => !submitted.has(document.id))) {
        throw new ApiError(409, "Open and confirm every active legal document before continuing.");
      }
    }
    const existingAcks = await tx.buyerLegalAcknowledgement.findMany({
      where: { reservationId: buyerCase.id },
      select: { legalDocumentId: true, documentVersion: true },
    });
    const acknowledged = new Set(
      existingAcks.map((item) => `${item.legalDocumentId}:${item.documentVersion}`)
    );
    const outstanding = active.filter((document) => !acknowledged.has(`${document.id}:${document.version}`));
    if (buyerCase.legalAcceptedAt && outstanding.length === 0 && buyerCase.status !== "PLEDGE_CREATED") {
      return {
        status: buyerCase.status,
        changed: false,
        acknowledgedDocumentIds: active.map((document) => document.id),
        message: "You already confirmed that you read the current legal documents.",
      };
    }
    const reacknowledgement = Boolean(buyerCase.legalAcceptedAt);
    if (outstanding.length > 0) {
      await tx.buyerLegalAcknowledgement.createMany({
        data: outstanding.map((document) => ({
          buyerId,
          reservationId: buyerCase.id,
          legalDocumentId: document.id,
          documentVersion: document.version,
          acknowledgedAt: now,
          ipAddress: context.ip ?? null,
        })),
        skipDuplicates: true,
      });
    }
    await tx.buyerReservation.update({
      where: { id: buyerCase.id },
      data: { legalAcceptedAt: now },
    });
    let nextStatus = buyerCase.status as CaseStatus;
    if (buyerCase.status === "PLEDGE_CREATED") {
      await transitionBuyerCaseTx(tx, {
        caseId: buyerCase.id,
        toStatus: "LEGAL_READ",
        actor: { type: "BUYER", buyerId },
        reason: "Buyer confirmed reading the legal documents",
        ipAddress: context.ip ?? null,
      });
      nextStatus = "LEGAL_READ";
    }
    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: reacknowledgement ? "LEGAL_DOCUMENTS_REACKNOWLEDGED" : "LEGAL_DOCUMENTS_ACCEPTED",
        entityType: "BuyerReservation",
        entityId: buyerCase.id,
        details: {
          policy: settings.legalReackPolicy,
          documents: active.map((document) => ({ id: document.id, version: document.version })),
        },
        ipAddress: context.ip ?? null,
      },
    });
    return {
      status: nextStatus,
      changed: true,
      acknowledgedDocumentIds: active.map((document) => document.id),
      message: reacknowledgement
        ? "Updated legal documents confirmed. Your new acknowledgement is saved with its document versions."
        : "Legal documents confirmed. Next step: upload a KYC document or skip KYC.",
    };
  });
}

/** Render a live, unsigned agreement PDF preview for the buyer to review before signing. */
export async function getAgreementPreviewForBuyer(buyerId: string) {
  assertBuyerPortalReady();
  const settings = await getProgramSettings();
  assertAgreementConfigured(settings);
  const overview = await getBuyerPortalOverview(buyerId);
  const buyer = overview.buyer;
  const buyerCase = overview.currentCase;
  if (!buyerCase) throw new ApiError(404, "Buyer application not found.");
  if (["REGISTERED", "PLEDGE_CREATED", "REJECTED", "CLOSED", "CANCELLED"].includes(buyerCase.status)) {
    throw new ApiError(409, "The agreement preview is available after the legal-read stage.");
  }
  const template = await resolveAgreementTemplate(prisma, settings);
  const fullName = `${buyer.firstName ?? ""} ${buyer.lastName ?? ""}`.trim() || buyer.name;
  const bodyText = renderAgreementText({
    buyer: { name: fullName, email: buyer.email, phone: buyer.phone, country: buyer.country },
    buyerCase: {
      priceUsd: buyerCase.priceUsd,
      residence: buyerCase.residence,
      kycDocuments: buyerCase.documents.filter((document) => document.type === "KYC").length,
    },
    settings: { ...settings, agreementTemplate: template.body },
    agreementDate: new Date(),
  });
  const pdfBytes = await generateAgreementPdf({
    title: "Reservation Agreement",
    bodyText,
    reference: buyerCase.id,
    buyerName: fullName,
    signaturePng: null,
    signedAt: new Date(),
    status: "PREVIEW",
    company: {
      name: settings.companyName || DEFAULT_COMPANY_NAME,
      registration: settings.companyRegistration,
      address: settings.companyAddress,
      contact: settings.companyContact,
      signatoryName: settings.companySignatoryName,
      signatoryTitle: settings.companySignatoryTitle,
      sealText: settings.companySealText,
    },
    draft: !settings.legalReviewComplete,
  });
  await prisma.$transaction(async (tx) => {
    const fresh = await tx.buyerReservation.findUnique({
      where: { id: buyerCase.id },
      select: { agreementStatus: true, agreementSignedAt: true },
    });
    if (fresh && !fresh.agreementSignedAt && fresh.agreementStatus === "NOT_GENERATED") {
      await tx.buyerReservation.update({
        where: { id: buyerCase.id },
        data: { agreementStatus: "GENERATED" },
      });
    }
    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: "AGREEMENT_PREVIEW_DOWNLOADED",
        entityType: "BuyerReservation",
        entityId: buyerCase.id,
        details: { templateVersion: template.version },
      },
    });
  });
  return {
    content: pdfBytes,
    fileName: `reservation-agreement-preview-${buyerCase.id.slice(-8)}.pdf`,
    templateVersion: template.version,
    templateId: template.id,
  };
}

/** Active agreement template for buyer-facing rendering (published version first, then saved template). */
export async function getActiveAgreementTemplateForBuyer() {
  const settings = await getProgramSettings();
  return resolveAgreementTemplate(prisma, settings);
}

export async function skipKyc(buyerId: string, context: { ip?: string | null } = {}) {
  const settings = await getProgramSettings();
  return prisma.$transaction(async (tx) => {
    const buyerCase = await activeCaseForBuyer(tx, buyerId);
    if (buyerCase.kycCompletedAt) {
      throw new ApiError(409, "The KYC step is already complete.");
    }
    if (buyerCase.status !== "LEGAL_READ") {
      throw new ApiError(409, "Confirm the legal documents before skipping KYC.");
    }
    const now = new Date();
    await tx.buyerReservation.update({
      where: { id: buyerCase.id },
      data: { kycSkippedAt: now, kycCompletedAt: now },
    });
    await transitionBuyerCaseTx(tx, {
      caseId: buyerCase.id,
      toStatus: "KYC_COMPLETED",
      actor: { type: "BUYER", buyerId },
      reason: "Buyer skipped KYC to sign the agreement",
      ipAddress: context.ip ?? null,
    });
    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: "KYC_SKIPPED",
        entityType: "BuyerReservation",
        entityId: buyerCase.id,
        ipAddress: context.ip ?? null,
      },
    });
    return {
      status: "KYC_COMPLETED",
      message:
        "KYC skipped. You can now sign your reservation agreement." +
        (settings.kycRequiredBeforeApproval
          ? " Note: MIRAI staff still require a KYC document before approval, and you can upload it later from KYC documents."
          : ""),
    };
  });
}

export async function uploadKycDocument(params: {
  buyerId: string;
  documentType: string;
  bytes: Buffer;
  filename: string;
  declaredMime?: string | null;
  ip?: string | null;
}) {
  assertBuyerPortalReady();
  const documentType = kycDocumentTypeSchema.parse(params.documentType);
  const validated = validateDocumentUpload({
    bytes: params.bytes,
    filename: params.filename,
    declaredMime: params.declaredMime,
    maxSizeMb: DOCUMENT_MAX_MB,
    allowedFormats: [...KYC_DOCUMENT_FORMATS],
  });

  const storedKeys: string[] = [];
  try {
    return await prisma.$transaction(async (tx) => {
      const buyerCase = await activeCaseForBuyer(tx, params.buyerId);
      if (!buyerCase.legalAcceptedAt) {
        throw new ApiError(409, "Read and confirm the legal documents before uploading KYC.");
      }
      if (buyerCase.status === "REGISTERED" || buyerCase.status === "PLEDGE_CREATED") {
        throw new ApiError(409, "Confirm the legal documents before uploading KYC.");
      }
      const key = await storeEncrypted(params.bytes);
      storedKeys.push(key);
      const created = await tx.buyerDocument.create({
        data: {
          buyerId: params.buyerId,
          reservationId: buyerCase.id,
          type: "KYC",
          title: `KYC document — ${documentType}`,
          status: "PENDING_REVIEW",
          originalName: validated.safeName,
          privateKey: key,
          mimeType: validated.mime,
          sizeBytes: validated.sizeBytes,
        },
        select: SAFE_BUYER_DOCUMENT_SELECT,
      });

      let nextStatus = buyerCase.status as CaseStatus;
      if (!buyerCase.kycCompletedAt) {
        await tx.buyerReservation.update({
          where: { id: buyerCase.id },
          data: { kycCompletedAt: new Date() },
        });
        if (buyerCase.status === "LEGAL_READ") {
          await transitionBuyerCaseTx(tx, {
            caseId: buyerCase.id,
            toStatus: "KYC_COMPLETED",
            actor: { type: "BUYER", buyerId: params.buyerId },
            reason: "Buyer uploaded a KYC document",
            ipAddress: params.ip ?? null,
          });
          nextStatus = "KYC_COMPLETED";
        }
      }
      await tx.buyerActivity.create({
        data: {
          buyerId: params.buyerId,
          action: "KYC_DOCUMENT_UPLOADED",
          entityType: "BuyerDocument",
          entityId: created.id,
          details: { documentType, sizeBytes: validated.sizeBytes },
          ipAddress: params.ip ?? null,
        },
      });
      return {
        document: created,
        status: nextStatus,
        message: "KYC document uploaded. Status: Awaiting review.",
      };
    });
  } catch (error) {
    await deleteStoredKeys(storedKeys);
    throw error;
  }
}

export async function signReservationAgreement(
  buyerId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertBuyerPortalReady();
  const input = agreementSignSchema.parse(rawInput);
  const settings = await getProgramSettings();
  assertAgreementConfigured(settings);
  const signaturePng = decodeSignaturePng(input.signature);
  const storedKeys: string[] = [];

  try {
    return await prisma.$transaction(async (tx) => {
      const buyer = await tx.buyerAccount.findUnique({
        where: { id: buyerId },
        select: { id: true, email: true, phone: true, country: true },
      });
      if (!buyer) throw new ApiError(404, "Buyer account not found.");

      const buyerCase = await activeCaseForBuyer(tx, buyerId);
      const caseWithResidence = await tx.buyerReservation.findUniqueOrThrow({
        where: { id: buyerCase.id },
        include: {
          residence: {
            select: {
              id: true,
              bedrooms: true,
              bathrooms: true,
              areaSqm: true,
              floorLabel: true,
              viewLabel: true,
            },
          },
        },
      });

      if (!caseWithResidence.kycCompletedAt) {
        throw new ApiError(409, "Complete or skip the KYC step before signing the agreement.");
      }
      if (!["KYC_COMPLETED", "CHANGES_REQUESTED"].includes(caseWithResidence.status)) {
        if (caseWithResidence.status === "LEGAL_READ") {
          throw new ApiError(409, "Complete or skip the KYC step before signing the agreement.");
        }
        if (caseWithResidence.agreementSignedAt) {
          throw new ApiError(409, "Your reservation agreement is already signed and cannot be signed again.");
        }
        throw new ApiError(409, "The reservation agreement cannot be signed at this stage.");
      }
      if (!caseWithResidence.legalAcceptedAt) {
        throw new ApiError(409, "Confirm that you read the legal documents first.");
      }
      if (!caseWithResidence.residenceId || !caseWithResidence.residence || caseWithResidence.priceUsd === null) {
        throw new ApiError(
          422,
          "Choose a residence of interest before signing the reservation agreement."
        );
      }
      const outstandingLegal = await outstandingLegalDocuments(
        tx,
        caseWithResidence,
        settings.legalReackPolicy
      );
      if (outstandingLegal.length > 0) {
        throw new ApiError(
          409,
          "MIRAI published updated legal documents. Read and confirm the current legal documents before signing the agreement."
        );
      }

      const now = new Date();
      const fullName = `${input.firstName} ${input.lastName}`.trim();
      const template = await resolveAgreementTemplate(tx, settings);
      const kycDocuments = await tx.buyerDocument.count({
        where: { reservationId: caseWithResidence.id, type: "KYC" },
      });
      const bodyText = renderAgreementText({
        buyer: {
          name: fullName,
          email: buyer.email,
          phone: buyer.phone,
          country: buyer.country,
        },
        buyerCase: {
          priceUsd: caseWithResidence.priceUsd,
          residence: caseWithResidence.residence,
          kycDocuments,
        },
        settings: { ...settings, agreementTemplate: template.body },
        agreementDate: now,
      });

      const pdfBytes = await generateAgreementPdf({
        title: "Reservation Agreement",
        bodyText,
        reference: caseWithResidence.id,
        buyerName: fullName,
        signaturePng,
        signedAt: now,
        status: "SIGNED",
        company: {
          name: settings.companyName || DEFAULT_COMPANY_NAME,
          registration: settings.companyRegistration,
          address: settings.companyAddress,
          contact: settings.companyContact,
          signatoryName: settings.companySignatoryName,
          signatoryTitle: settings.companySignatoryTitle,
          sealText: settings.companySealText,
        },
        draft: !settings.legalReviewComplete,
      });

      const signatureKey = await storeEncrypted(signaturePng);
      storedKeys.push(signatureKey);
      const pdfKey = await storeEncrypted(pdfBytes);
      storedKeys.push(pdfKey);

      // Older signed previews stay stored for history but are marked superseded.
      await tx.buyerDocument.updateMany({
        where: {
          reservationId: caseWithResidence.id,
          type: "SIGNED_AGREEMENT",
          isFinal: false,
          status: { not: "NEEDS_ACTION" },
        },
        data: { status: "NEEDS_ACTION", reviewNote: "Superseded by a newer signature." },
      });

      const signedDocument = await tx.buyerDocument.create({
        data: {
          buyerId,
          reservationId: caseWithResidence.id,
          type: "SIGNED_AGREEMENT",
          title: "Signed Reservation Agreement",
          status: "PENDING_REVIEW",
          originalName: `reservation-agreement-signed-${caseWithResidence.id.slice(-8)}.pdf`,
          privateKey: pdfKey,
          mimeType: "application/pdf",
          sizeBytes: pdfBytes.length,
          sha256: sha256Hex(pdfBytes),
        },
        select: SAFE_BUYER_DOCUMENT_SELECT,
      });

      await tx.buyerAccount.update({
        where: { id: buyerId },
        data: { firstName: input.firstName, lastName: input.lastName, name: fullName },
      });

      await tx.buyerReservation.update({
        where: { id: caseWithResidence.id },
        data: {
          agreementSignatureKey: signatureKey,
          agreementSnapshot: bodyText,
          agreementSignedAt: now,
          agreementSignerName: fullName,
          agreementSignedIp: context.ip ?? null,
          agreementStatus: "SIGNED",
          agreementTemplateId: template.id,
          agreementTemplateVersion: template.version,
          agreementVersion: { increment: 1 },
          decisionReason: null,
          nextStep: null,
        },
      });

      await transitionBuyerCaseTx(tx, {
        caseId: caseWithResidence.id,
        toStatus: "AWAITING_REVIEW",
        actor: { type: "BUYER", buyerId },
        reason:
          caseWithResidence.status === "CHANGES_REQUESTED"
            ? "Buyer signed the updated reservation agreement"
            : "Buyer signed the reservation agreement",
        ipAddress: context.ip ?? null,
      });

      await tx.buyerActivity.create({
        data: {
          buyerId,
          action: "AGREEMENT_SIGNED",
          entityType: "BuyerDocument",
          entityId: signedDocument.id,
          details: { agreementVersion: caseWithResidence.agreementVersion + 1 },
          ipAddress: context.ip ?? null,
        },
      });

      return {
        document: signedDocument,
        status: "AWAITING_REVIEW",
        message:
          "Your reservation agreement was signed on screen and sent to MIRAI staff for review. Status: Awaiting review.",
      };
    });
  } catch (error) {
    await deleteStoredKeys(storedKeys);
    throw error;
  }
}

export async function resubmitForReview(buyerId: string, context: { ip?: string | null } = {}) {
  const settings = await getProgramSettings();
  return prisma.$transaction(async (tx) => {
    const buyerCase = await activeCaseForBuyer(tx, buyerId);
    if (buyerCase.status !== "CHANGES_REQUESTED") {
      throw new ApiError(409, "Only an application with requested changes can be resubmitted.");
    }
    if (!buyerCase.agreementSignedAt || !buyerCase.agreementSignatureKey) {
      throw new ApiError(409, "Sign your reservation agreement before resubmitting.");
    }
    if (settings.kycRequiredBeforeApproval) {
      const kycCount = await tx.buyerDocument.count({
        where: { reservationId: buyerCase.id, type: "KYC" },
      });
      if (kycCount < 1) {
        throw new ApiError(422, "Upload a KYC identity document before resubmitting for review.");
      }
    }
    await tx.buyerReservation.update({
      where: { id: buyerCase.id },
      data: { decisionReason: null, nextStep: null },
    });
    await transitionBuyerCaseTx(tx, {
      caseId: buyerCase.id,
      toStatus: "AWAITING_REVIEW",
      actor: { type: "BUYER", buyerId },
      reason: "Buyer resubmitted the application for review",
      ipAddress: context.ip ?? null,
    });
    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: "APPLICATION_RESUBMITTED",
        entityType: "BuyerReservation",
        entityId: buyerCase.id,
        ipAddress: context.ip ?? null,
      },
    });
    return {
      status: "AWAITING_REVIEW",
      message: "Your application was resubmitted to MIRAI staff for review. Status: Awaiting review.",
    };
  });
}

// ---------------------------------------------------------------------------
// Stage 8: change residence before approval, commitment letter and wire proof
// ---------------------------------------------------------------------------

export async function changeCommitmentResidence(
  buyerId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  const input = residenceChangeSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const buyerCase = await activeCaseForBuyer(tx, buyerId);
    const lockedStatuses: CaseStatus[] = ["APPROVED", "PAYMENT_SENT"];
    if (lockedStatuses.includes(buyerCase.status)) {
      throw new ApiError(
        409,
        "Your commitment is locked after approval. Contact the MIRAI team if the amount or residence must change."
      );
    }
    if (!["REGISTERED", "PLEDGE_CREATED", "LEGAL_READ", "KYC_COMPLETED", "AWAITING_REVIEW", "CHANGES_REQUESTED"].includes(buyerCase.status)) {
      throw new ApiError(409, "The residence cannot be changed at this stage.");
    }
    if (buyerCase.status === "REGISTERED") {
      throw new ApiError(409, "Verify your email address before changing the residence.");
    }
    const residence = await tx.residence.findUnique({
      where: { id: input.residenceId },
      select: { id: true, status: true, priceUsd: true },
    });
    if (!residence) throw new ApiError(422, "The selected residence was not found.");
    if (residence.id === buyerCase.residenceId) {
      return {
        status: buyerCase.status,
        residenceId: residence.id,
        priceUsd: buyerCase.priceUsd,
        message: "This residence is already selected for your commitment.",
      };
    }
    if (residence.status !== "AVAILABLE" || residence.priceUsd === null || residence.priceUsd <= 0) {
      throw new ApiError(409, "This residence is not available. Choose another available residence.");
    }

    const wasSigned =
      buyerCase.status === "AWAITING_REVIEW" || buyerCase.status === "CHANGES_REQUESTED";
    await tx.buyerReservation.update({
      where: { id: buyerCase.id },
      data: {
        residenceId: residence.id,
        priceUsd: residence.priceUsd,
        ...(wasSigned
          ? {
              agreementSignedAt: null,
              agreementSnapshot: null,
              agreementSignatureKey: null,
              agreementSignerName: null,
              agreementStatus: "SUPERSEDED",
              agreementTemplateId: null,
              agreementTemplateVersion: null,
              decisionReason: null,
              nextStep: null,
            }
          : {}),
      },
    });

    let nextStatus = buyerCase.status as CaseStatus;
    if (wasSigned) {
      await tx.buyerDocument.updateMany({
        where: {
          reservationId: buyerCase.id,
          type: "SIGNED_AGREEMENT",
          isFinal: false,
          status: { not: "NEEDS_ACTION" },
        },
        data: {
          status: "NEEDS_ACTION",
          reviewNote: "Superseded after the buyer changed the residence. Sign the updated agreement.",
        },
      });
      if (buyerCase.status === "AWAITING_REVIEW") {
        // Sending the case back to signing is a change from the review stage.
        await tx.buyerReservation.update({
          where: { id: buyerCase.id },
          data: { status: "KYC_COMPLETED" },
        });
        await tx.buyerCaseStatusHistory.create({
          data: {
            reservationId: buyerCase.id,
            fromStatus: "AWAITING_REVIEW",
            toStatus: "KYC_COMPLETED",
            changedByBuyerId: buyerId,
            reason: "Residence changed — agreement must be signed again",
          },
        });
        await tx.buyerActivity.create({
          data: {
            buyerId,
            action: "APPLICATION_STATUS_UPDATED",
            entityType: "BuyerReservation",
            entityId: buyerCase.id,
            details: {
              from: "AWAITING_REVIEW",
              to: "KYC_COMPLETED",
              reason: "Residence changed by buyer",
            },
            ipAddress: context.ip ?? null,
          },
        });
      }
      nextStatus = "KYC_COMPLETED";
    }

    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: "RESIDENCE_CHANGED",
        entityType: "BuyerReservation",
        entityId: buyerCase.id,
        details: {
          fromResidenceId: buyerCase.residenceId,
          toResidenceId: residence.id,
          fromAmountUsd: buyerCase.priceUsd,
          toAmountUsd: residence.priceUsd,
        },
        ipAddress: context.ip ?? null,
      },
    });

    return {
      status: nextStatus,
      residenceId: residence.id,
      priceUsd: residence.priceUsd,
      message: wasSigned
        ? "Residence updated. Because your agreement was already signed, sign the updated Reservation Agreement again before review."
        : "Residence and committed amount updated.",
    };
  });
}

export async function sendCommitmentCode(
  buyerId: string,
  context: { ip?: string | null } = {}
) {
  assertBuyerPortalReady();
  const settings = await getProgramSettings();
  assertLetterGenerationAllowed(settings);

  const buyer = await prisma.buyerAccount.findUnique({
    where: { id: buyerId },
    select: { id: true, email: true, isActive: true },
  });
  if (!buyer || !buyer.isActive) throw new ApiError(404, "Buyer account not found.");

  const code = await prisma.$transaction(async (tx) => {
    const buyerCase = await activeCaseForBuyer(tx, buyerId);
    if (buyerCase.status !== "APPROVED") {
      if (buyerCase.status === "PAYMENT_SENT" || buyerCase.status === "COMPLETE") {
        throw new ApiError(409, "Your payment proof was already received. Download your letter from Documents.");
      }
      throw new ApiError(
        409,
        "The commitment letter is available after MIRAI staff approve your commitment."
      );
    }
    if (buyerCase.priceUsd === null) {
      throw new ApiError(422, "Choose a residence before generating a commitment letter.");
    }
    const now = new Date();
    await tx.buyerEmailToken.deleteMany({ where: { buyerId, type: "COMMITMENT_CODE" } });
    const otp = createBuyerEmailOtp();
    await tx.buyerEmailToken.create({
      data: {
        buyerId,
        type: "COMMITMENT_CODE",
        tokenHash: hashBuyerCommitmentCode(buyerId, otp),
        expiresAt: new Date(now.getTime() + COMMITMENT_CODE_TTL_MS),
      },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId,
        action: "COMMITMENT_CODE_SENT",
        entityType: "BuyerAccount",
        entityId: buyerId,
        ipAddress: context.ip ?? null,
      },
    });
    return otp;
  });

  const transport = await sendBuyerEmail({
    to: buyer.email,
    subject: "Your MIRAI commitment letter verification code",
    text: `Your verification code is:\n\n${code}\n\nEnter this code in the buyer portal within 30 minutes to generate your commitment letter for your bank. Do not share this code with anyone. If you did not request it, ignore this email and consider changing your password.`,
  });

  return {
    message: `We sent a 6-digit verification code to ${maskEmail(buyer.email)}. It expires in 30 minutes.`,
    ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
      ? { devCode: code }
      : {}),
  };
}

export async function generateCommitmentLetter(
  buyerId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertBuyerPortalReady();
  const input = commitmentLetterSchema.parse(rawInput);
  const fundingDate = new Date(`${input.expectedFundingDate}T00:00:00.000Z`);
  if (Number.isNaN(fundingDate.getTime())) {
    throw new ApiError(422, "Enter a valid expected funding date.");
  }
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  if (fundingDate.getTime() < todayUtc.getTime()) {
    throw new ApiError(422, "The expected funding date cannot be in the past.");
  }
  const settings = await getProgramSettings();
  assertLetterGenerationAllowed(settings);
  const signaturePng = decodeSignaturePng(input.signature);
  const draft = !settings.legalReviewComplete;
  const storedKeys: string[] = [];

  try {
    return await prisma.$transaction(async (tx) => {
      const buyer = await tx.buyerAccount.findUnique({
        where: { id: buyerId },
        select: { id: true, email: true, buyerCode: true, isActive: true },
      });
      if (!buyer || !buyer.isActive) throw new ApiError(404, "Buyer account not found.");

      const buyerCase = await activeCaseForBuyer(tx, buyerId);
      if (buyerCase.status !== "APPROVED") {
        if (buyerCase.status === "PAYMENT_SENT" || buyerCase.status === "COMPLETE") {
          throw new ApiError(
            409,
            "A commitment letter already exists for this approved commitment. Download it from Documents."
          );
        }
        throw new ApiError(
          409,
          "The commitment letter can be generated only after MIRAI staff approve your commitment."
        );
      }
      if (buyerCase.priceUsd === null) {
        throw new ApiError(422, "The committed amount is missing. Contact the MIRAI team.");
      }

      const now = new Date();
      const tokenHash = hashBuyerCommitmentCode(buyerId, input.code);
      const record = await tx.buyerEmailToken.findUnique({
        where: { tokenHash },
        select: { id: true, buyerId: true, type: true, expiresAt: true, usedAt: true },
      });
      if (
        !record ||
        record.buyerId !== buyerId ||
        record.type !== "COMMITMENT_CODE" ||
        record.usedAt ||
        record.expiresAt <= now
      ) {
        throw new ApiError(410, "This verification code is invalid or has expired. Request a new code.");
      }
      const claimed = await tx.buyerEmailToken.updateMany({
        where: { id: record.id, buyerId, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new ApiError(410, "This verification code was already used. Request a new code.");
      }

      let buyerCode = buyer.buyerCode;
      if (!buyerCode) {
        buyerCode = await generateUniqueBuyerCode(tx);
      }

      const fullName = `${input.firstName} ${input.lastName}`.trim();
      await tx.buyerAccount.update({
        where: { id: buyerId },
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          name: fullName,
          ...(buyer.buyerCode ? {} : { buyerCode }),
        },
      });

      const reference = await nextCommitmentReference(tx);
      const company = {
        name: settings.companyName || DEFAULT_COMPANY_NAME,
        registration: settings.companyRegistration,
        address: settings.companyAddress,
        contact: settings.companyContact,
        signatoryName: settings.companySignatoryName || (draft ? "[AUTHORISED SIGNATORY TO BE CONFIRMED]" : ""),
        signatoryTitle: settings.companySignatoryTitle || (draft ? "[TITLE TO BE CONFIRMED]" : ""),
        sealText: settings.companySealText,
      };
      const bank = {
        beneficiaryName: settings.bankBeneficiaryName || (draft ? "[BENEFICIARY TO BE CONFIRMED]" : ""),
        bankName: settings.bankName || (draft ? "[BANK TO BE CONFIRMED]" : ""),
        accountNumber: settings.bankAccountNumber || (draft ? "[ACCOUNT NUMBER / IBAN TO BE CONFIRMED]" : ""),
        swiftCode: settings.bankSwiftCode || (draft ? "[SWIFT / BIC TO BE CONFIRMED]" : ""),
        routingNumber: settings.bankRoutingNumber,
        referenceMemo: settings.bankReferenceMemo || `Commitment ${reference}`,
      };
      const instrument = settings.instrumentDescription || DEFAULT_INSTRUMENT;
      const purposeOfFunds = settings.purposeOfFunds || DEFAULT_PURPOSE_OF_FUNDS;
      const agreementDate = formatPdfDate(buyerCase.agreementSignedAt ?? now);
      const expectedFundingDate = formatPdfDate(fundingDate);

      const snapshot: CommitmentLetterSnapshot = {
        reference,
        generatedAt: now.toISOString(),
        draft,
        company,
        bank,
        investor: {
          firstName: input.firstName,
          lastName: input.lastName,
          fullName,
          nationality: input.nationality,
          documentType: input.documentType,
          idNumber: input.idNumber,
        },
        instrument,
        committedAmountUsd: buyerCase.priceUsd,
        currency: buyerCase.currency || "USD",
        agreementDate,
        expectedFundingDate,
        purposeOfFunds,
        residenceId: buyerCase.residenceId,
      };

      const pdfBytes = await generateCommitmentLetterPdf({
        reference,
        generatedAt: now,
        companyName: company.name,
        companyRegistration: company.registration,
        companyAddress: company.address,
        companyContact: company.contact,
        signatoryName: company.signatoryName,
        signatoryTitle: company.signatoryTitle,
        investor: snapshot.investor,
        instrument,
        committedAmountUsd: buyerCase.priceUsd,
        currency: snapshot.currency,
        agreementDate,
        expectedFundingDate,
        purposeOfFunds,
        bank,
        signaturePng,
        draft,
      });

      const signatureKey = await storeEncrypted(signaturePng);
      storedKeys.push(signatureKey);
      const pdfKey = await storeEncrypted(pdfBytes);
      storedKeys.push(pdfKey);

      await tx.buyerDocument.updateMany({
        where: {
          reservationId: buyerCase.id,
          type: "COMMITMENT_LETTER",
          status: { in: ["AVAILABLE", "PENDING_REVIEW"] },
        },
        data: { status: "NEEDS_ACTION", reviewNote: "Superseded by a regenerated letter." },
      });

      const letterDocument = await tx.buyerDocument.create({
        data: {
          buyerId,
          reservationId: buyerCase.id,
          type: "COMMITMENT_LETTER",
          title: "Commitment Confirmation Letter",
          status: "AVAILABLE",
          originalName: `commitment-letter-${reference}.pdf`,
          privateKey: pdfKey,
          mimeType: "application/pdf",
          sizeBytes: pdfBytes.length,
          sha256: sha256Hex(pdfBytes),
        },
        select: SAFE_BUYER_DOCUMENT_SELECT,
      });

      await tx.buyerReservation.update({
        where: { id: buyerCase.id },
        data: {
          commitmentLetter: snapshot as unknown as Prisma.InputJsonValue,
          commitmentSignatureKey: signatureKey,
          commitmentLetterReference: reference,
          commitmentLetterGeneratedAt: now,
          commitmentLetterVersion: { increment: 1 },
        },
      });

      await tx.buyerActivity.create({
        data: {
          buyerId,
          action: "COMMITMENT_LETTER_GENERATED",
          entityType: "BuyerDocument",
          entityId: letterDocument.id,
          details: { reference, draft },
          ipAddress: context.ip ?? null,
        },
      });

      return {
        reference,
        documentId: letterDocument.id,
        draft,
        message: draft
          ? "Draft commitment letter generated. It is marked DRAFT and must not be presented to a bank until MIRAI staff complete legal review and enter verified company details."
          : "Commitment letter generated. Download the PDF and give it to your bank.",
      };
    });
  } catch (error) {
    await deleteStoredKeys(storedKeys);
    throw error;
  }
}

export async function getLatestCommitmentLetterForBuyer(buyerId: string) {
  const letter = await prisma.buyerDocument.findFirst({
    where: { buyerId, type: "COMMITMENT_LETTER", status: "AVAILABLE" },
    orderBy: { createdAt: "desc" },
    select: { id: true, privateKey: true, originalName: true, sizeBytes: true, sha256: true, createdAt: true },
  });
  if (!letter?.privateKey) throw new ApiError(404, "No commitment letter has been generated yet.");
  const content = await readEncrypted(letter.privateKey);
  return { content, fileName: letter.originalName ?? "commitment-letter.pdf", documentId: letter.id };
}

export async function uploadPaymentProof(params: {
  buyerId: string;
  bytes: Buffer;
  filename: string;
  declaredMime?: string | null;
  amountUsd: number;
  paymentDate: string;
  transactionReference: string;
  ip?: string | null;
}) {
  assertBuyerPortalReady();
  const meta = paymentProofMetaSchema.parse({
    amountUsd: params.amountUsd,
    paymentDate: params.paymentDate,
    transactionReference: params.transactionReference,
  });
  const paidAt = new Date(`${meta.paymentDate}T00:00:00.000Z`);
  if (Number.isNaN(paidAt.getTime())) {
    throw new ApiError(422, "Enter a valid payment date.");
  }
  if (paidAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    throw new ApiError(422, "The payment date cannot be in the future.");
  }
  const validated = validateDocumentUpload({
    bytes: params.bytes,
    filename: params.filename,
    declaredMime: params.declaredMime,
    maxSizeMb: DOCUMENT_MAX_MB,
    allowedFormats: ["pdf", "jpg", "jpeg", "png"],
  });
  const storedKeys: string[] = [];

  try {
    return await prisma.$transaction(async (tx) => {
      const buyerCase = await activeCaseForBuyer(tx, params.buyerId);
      if (buyerCase.status === "PAYMENT_SENT") {
        throw new ApiError(409, "Your payment proof is already awaiting staff review.");
      }
      if (buyerCase.status !== "APPROVED") {
        throw new ApiError(
          409,
          "Payment proof can be uploaded only after your commitment is approved and your letter is generated."
        );
      }
      if (!buyerCase.commitmentLetterGeneratedAt) {
        throw new ApiError(
          409,
          "Generate your commitment letter and check the designated account before sending the wire."
        );
      }
      if (buyerCase.priceUsd === null) {
        throw new ApiError(422, "The committed amount is missing. Contact the MIRAI team.");
      }

      const key = await storeEncrypted(params.bytes);
      storedKeys.push(key);
      const now = new Date();
      const document = await tx.buyerDocument.create({
        data: {
          buyerId: params.buyerId,
          reservationId: buyerCase.id,
          type: "PAYMENT_PROOF",
          title: "Payment proof / wire receipt",
          status: "PENDING_REVIEW",
          originalName: validated.safeName,
          privateKey: key,
          mimeType: validated.mime,
          sizeBytes: validated.sizeBytes,
          sha256: sha256Hex(params.bytes),
        },
        select: SAFE_BUYER_DOCUMENT_SELECT,
      });
      const payment = await tx.buyerPayment.create({
        data: {
          reservationId: buyerCase.id,
          label: "Committed amount wire payment",
          amountUsd: meta.amountUsd,
          status: "SUBMITTED",
          receiptReference: meta.transactionReference,
          paidAt,
          reportedAt: now,
          evidenceDocumentId: document.id,
        },
        select: { id: true },
      });
      await tx.buyerReservation.update({
        where: { id: buyerCase.id },
        data: { paymentProofUploadedAt: now },
      });
      await transitionBuyerCaseTx(tx, {
        caseId: buyerCase.id,
        toStatus: "PAYMENT_SENT",
        actor: { type: "BUYER", buyerId: params.buyerId },
        reason: "Buyer uploaded wire payment proof",
        ipAddress: params.ip ?? null,
      });
      await tx.buyerActivity.create({
        data: {
          buyerId: params.buyerId,
          action: "PAYMENT_PROOF_UPLOADED",
          entityType: "BuyerDocument",
          entityId: document.id,
          details: {
            sizeBytes: validated.sizeBytes,
            declaredAmountUsd: meta.amountUsd,
            expectedAmountUsd: buyerCase.priceUsd,
            paymentDate: meta.paymentDate,
            transactionReference: meta.transactionReference,
            paymentId: payment.id,
          },
          ipAddress: params.ip ?? null,
        },
      });
      return {
        document,
        paymentId: payment.id,
        status: "PAYMENT_SENT",
        message:
          "Payment proof submitted. Your commitment is Payment sent — awaiting staff review. MIRAI staff re-check the receipt before completion.",
      };
    });
  } catch (error) {
    await deleteStoredKeys(storedKeys);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Buyer document helpers
// ---------------------------------------------------------------------------

export async function getOwnedDocumentVerification(buyerId: string, documentId: string) {
  const document = await prisma.buyerDocument.findFirst({
    where: { id: documentId, buyerId, isFinal: true },
    select: {
      id: true,
      reservationId: true,
      title: true,
      type: true,
      originalName: true,
      sizeBytes: true,
      sha256: true,
      createdAt: true,
      privateKey: true,
    },
  });
  if (!document) throw new ApiError(404, "Final document not found.");
  let checksum = document.sha256;
  if (!checksum && document.privateKey) {
    checksum = sha256Hex(await readEncrypted(document.privateKey));
  }
  return {
    documentId: document.id,
    reference: document.reservationId,
    title: document.title,
    type: document.type,
    fileName: document.originalName,
    sizeBytes: document.sizeBytes,
    sha256: checksum,
    algorithm: "SHA-256",
    issuedAt: document.createdAt.toISOString(),
    message:
      "This is the fingerprint stored by MIRAI when the final file was issued. Use Authenticate to compare it with the file you downloaded.",
  };
}

export async function getActiveLegalDocumentForBuyer(id: string) {
  const now = new Date();
  const document = await prisma.buyerLegalDocument.findFirst({
    where: {
      id,
      isActive: true,
      OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
    },
    select: { id: true, privateKey: true, originalName: true, version: true },
  });
  if (!document?.privateKey) throw new ApiError(404, "Legal document not found.");
  return { content: await readEncrypted(document.privateKey), fileName: document.originalName };
}

export async function getLegalDocumentForAdmin(actor: Actor, id: string) {
  assertPermission(actor, "manageBuyerReservations");
  const document = await prisma.buyerLegalDocument.findUnique({
    where: { id },
    select: { privateKey: true, originalName: true },
  });
  if (!document) throw new ApiError(404, "Legal document not found.");
  return { content: await readEncrypted(document.privateKey), fileName: document.originalName };
}

export async function listActiveLegalDocuments() {
  const now = new Date();
  return prisma.buyerLegalDocument.findMany({
    where: {
      isActive: true,
      OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      version: true,
      effectiveAt: true,
      publishedAt: true,
      originalName: true,
      sizeBytes: true,
      createdAt: true,
    },
  });
}

// ---------------------------------------------------------------------------
// Staff: KYC review, payment proof confirmation and completion
// ---------------------------------------------------------------------------

export async function reviewKycDocument(
  actor: Actor,
  documentId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = kycReviewSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const current = await tx.buyerDocument.findUnique({
      where: { id: documentId },
      select: { id: true, buyerId: true, reservationId: true, status: true, type: true },
    });
    if (!current) throw new ApiError(404, "Buyer document not found.");
    if (current.type !== "KYC") {
      throw new ApiError(409, "Only KYC identity documents can be reviewed here.");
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
    await tx.buyerActivity.create({
      data: {
        buyerId: current.buyerId,
        action: "KYC_DOCUMENT_REVIEWED",
        entityType: "BuyerDocument",
        entityId: documentId,
        details: { from: current.status, to: input.status },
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

export interface PaymentProofReviewResult {
  status: "APPROVED" | "COMPLETE";
  paymentId: string;
  verifiedAmountUsd: number | null;
  finalDocumentIds: string[];
  message: string;
}

export async function reviewPaymentProof(
  actor: Actor,
  caseId: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
): Promise<PaymentProofReviewResult> {
  assertPermission(actor, "manageBuyerReservations");
  const input = paymentProofReviewSchema.parse(rawInput);
  const settings = await getProgramSettings();

  if (input.action === "NEEDS_ACTION") {
    const reason = input.note!.trim();
    return prisma.$transaction(async (tx) => {
      const buyerCase = await tx.buyerReservation.findUnique({
        where: { id: caseId },
        select: { id: true, buyerId: true, status: true },
      });
      if (!buyerCase) throw new ApiError(404, "Buyer application not found.");
      if (buyerCase.status !== "PAYMENT_SENT") {
        throw new ApiError(409, "Only a payment proof awaiting review can be sent back for action.");
      }
      const payment = await tx.buyerPayment.findFirst({
        where: {
          reservationId: caseId,
          status: { in: [...OPEN_PAYMENT_STATUSES] },
          evidenceDocumentId: { not: null },
        },
        orderBy: { createdAt: "desc" },
        select: { id: true, amountUsd: true, evidenceDocumentId: true },
      });
      if (!payment) throw new ApiError(409, "No pending payment proof was found for this application.");

      const now = new Date();
      await tx.buyerPayment.update({
        where: { id: payment.id },
        data: {
          status: "CHANGES_REQUESTED",
          verifiedById: actor.id,
          verifiedAt: now,
          reviewNote: reason,
        },
      });
      if (payment.evidenceDocumentId) {
        await tx.buyerDocument.update({
          where: { id: payment.evidenceDocumentId },
          data: { status: "NEEDS_ACTION", reviewNote: reason, reviewedById: actor.id, reviewedAt: now },
        });
      }
      await tx.buyerReservation.update({
        where: { id: caseId },
        data: { decisionReason: `Payment proof needs action: ${reason}` },
      });
      await transitionBuyerCaseTx(tx, {
        caseId,
        toStatus: "APPROVED",
        actor: { type: "STAFF", user: actor },
        reason: `Payment proof needs action: ${reason}`,
        ipAddress: context.ip ?? null,
      });
      await tx.buyerActivity.create({
        data: {
          buyerId: buyerCase.buyerId,
          action: "PAYMENT_PROOF_NEEDS_ACTION",
          entityType: "BuyerPayment",
          entityId: payment.id,
          details: { reason },
          ipAddress: context.ip ?? null,
        },
      });
      await logAudit(tx, {
        actor,
        entityType: "BuyerPayment",
        entityId: payment.id,
        action: "REQUEST_CHANGES",
        before: { status: "SUBMITTED", amountUsd: payment.amountUsd },
        after: { status: "CHANGES_REQUESTED", reason },
        ipAddress: context.ip ?? null,
      });
      return {
        status: "APPROVED",
        paymentId: payment.id,
        verifiedAmountUsd: null,
        finalDocumentIds: [],
        message: "Payment proof marked as needing action. The buyer can upload a new proof.",
      };
    });
  }

  // CONFIRM: verify payment, generate final password-protected PDFs, complete.
  const draft = !settings.legalReviewComplete;
  const storedKeys: string[] = [];
  try {
    return await prisma.$transaction(async (tx) => {
      const buyerCase = await tx.buyerReservation.findUnique({
        where: { id: caseId },
        include: {
          buyer: {
            select: {
              id: true,
              name: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              country: true,
              buyerCode: true,
            },
          },
          residence: {
            select: {
              id: true,
              bedrooms: true,
              bathrooms: true,
              areaSqm: true,
              floorLabel: true,
              viewLabel: true,
            },
          },
          statusHistory: {
            where: { toStatus: "APPROVED" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { createdAt: true },
          },
        },
      });
      if (!buyerCase) throw new ApiError(404, "Buyer application not found.");
      if (buyerCase.status !== "PAYMENT_SENT") {
        throw new ApiError(409, "Payment confirmation is available only while the application is Payment sent.");
      }
      if (buyerCase.priceUsd === null) {
        throw new ApiError(422, "The committed amount is missing. Cannot confirm payment.");
      }
      const payment = await tx.buyerPayment.findFirst({
        where: {
          reservationId: caseId,
          status: { in: [...OPEN_PAYMENT_STATUSES] },
          evidenceDocumentId: { not: null },
        },
        orderBy: { createdAt: "desc" },
        select: { id: true, amountUsd: true, evidenceDocumentId: true },
      });
      if (!payment) throw new ApiError(409, "No pending payment proof was found for this application.");
      if (!buyerCase.agreementSignatureKey || !buyerCase.agreementSnapshot) {
        throw new ApiError(409, "The signed agreement data is missing. Contact technical support.");
      }

      let buyerCode = buyerCase.buyer.buyerCode;
      if (!buyerCode) {
        buyerCode = await generateUniqueBuyerCode(tx);
        await tx.buyerAccount.update({ where: { id: buyerCase.buyerId }, data: { buyerCode } });
      }

      const now = new Date();
      const note = input.note?.trim() || null;
      const updated = await tx.buyerPayment.updateMany({
        where: { id: payment.id, status: { in: [...OPEN_PAYMENT_STATUSES] } },
        data: {
          status: "CONFIRMED",
          verifiedById: actor.id,
          verifiedAt: now,
          paidAt: now,
          verifiedAmountUsd: buyerCase.priceUsd,
          reviewNote: note || "Wire payment verified by staff.",
        },
      });
      if (updated.count !== 1) throw new ApiError(409, "This payment changed. Refresh and try again.");
      if (payment.evidenceDocumentId) {
        await tx.buyerDocument.update({
          where: { id: payment.evidenceDocumentId },
          data: {
            status: "APPROVED",
            reviewNote: note || "Payment proof verified by staff.",
            reviewedById: actor.id,
            reviewedAt: now,
          },
        });
      }
      await tx.buyerReservation.update({
        where: { id: caseId },
        data: {
          confirmedAmountUsd: buyerCase.priceUsd,
          ...(note ? { decisionReason: note } : {}),
        },
      });

      const signatureStored = await readBuyerDocument(buyerCase.agreementSignatureKey);
      const signaturePng = decryptBuyerDocument(signatureStored);
      const signerName = buyerCase.agreementSignerName || buyerCase.buyer.name;
      const company = {
        name: settings.companyName || DEFAULT_COMPANY_NAME,
        registration: settings.companyRegistration,
        address: settings.companyAddress,
        contact: settings.companyContact,
        signatoryName: settings.companySignatoryName,
        signatoryTitle: settings.companySignatoryTitle,
        sealText: settings.companySealText,
      };
      const approvedAt = buyerCase.statusHistory[0]?.createdAt ?? now;
      const baseInput = {
        title: "Reservation Agreement",
        bodyText: buyerCase.agreementSnapshot,
        reference: buyerCase.id,
        buyerName: signerName,
        signaturePng,
        signedAt: buyerCase.agreementSignedAt ?? now,
        company,
        draft,
      };

      const signedPdf = await generateAgreementPdf({ ...baseInput, status: "SIGNED" });
      const approvedPdf = await generateAgreementPdf({
        ...baseInput,
        status: "APPROVED",
        approvedAt,
      });
      const protectedSigned = await protectPdfWithPassword(signedPdf, buyerCode);
      const protectedApproved = await protectPdfWithPassword(approvedPdf, buyerCode);

      const finalDocs = [
        {
          type: "APPROVED_AGREEMENT" as const,
          title: "Approved Reservation Agreement",
          originalName: `approved-reservation-agreement-${buyerCase.id.slice(-8)}.pdf`,
          bytes: protectedApproved,
        },
        {
          type: "SIGNED_AGREEMENT" as const,
          title: "Reservation Agreement (signed copy)",
          originalName: `reservation-agreement-signed-${buyerCase.id.slice(-8)}.pdf`,
          bytes: protectedSigned,
        },
      ];
      const createdFinalDocs: { id: string; title: string; type: string; sha256: string }[] = [];
      for (const item of finalDocs) {
        const key = await storeEncrypted(item.bytes);
        storedKeys.push(key);
        const hash = sha256Hex(item.bytes);
        const doc = await tx.buyerDocument.create({
          data: {
            buyerId: buyerCase.buyerId,
            reservationId: buyerCase.id,
            type: item.type,
            title: item.title,
            status: "AVAILABLE",
            originalName: item.originalName,
            privateKey: key,
            mimeType: "application/pdf",
            sizeBytes: item.bytes.length,
            isFinal: true,
            sha256: hash,
          },
          select: { id: true, title: true, type: true, sha256: true },
        });
        createdFinalDocs.push({ id: doc.id, title: doc.title, type: doc.type, sha256: doc.sha256 ?? hash });
      }

      await transitionBuyerCaseTx(tx, {
        caseId,
        toStatus: "COMPLETE",
        actor: { type: "STAFF", user: actor },
        reason: note || "Payment confirmed after staff reconciliation",
        ipAddress: context.ip ?? null,
      });

      await tx.buyerActivity.create({
        data: {
          buyerId: buyerCase.buyerId,
          action: "PAYMENT_CONFIRMED",
          entityType: "BuyerPayment",
          entityId: payment.id,
          details: {
            amountUsd: buyerCase.priceUsd,
            verifiedAmountUsd: buyerCase.priceUsd,
            finalDocumentIds: createdFinalDocs.map((item) => item.id),
          },
          ipAddress: context.ip ?? null,
        },
      });

      await logAudit(tx, {
        actor,
        entityType: "BuyerPayment",
        entityId: payment.id,
        action: "CONFIRM",
        before: { status: "SUBMITTED", amountUsd: payment.amountUsd },
        after: {
          status: "CONFIRMED",
          verifiedAmountUsd: buyerCase.priceUsd,
          verifiedById: actor.id,
          finalDocuments: createdFinalDocs,
        },
        ipAddress: context.ip ?? null,
      });
      for (const doc of createdFinalDocs) {
        await logAudit(tx, {
          actor,
          entityType: "BuyerDocument",
          entityId: doc.id,
          action: "CREATE",
          after: { buyerId: buyerCase.buyerId, type: doc.type, title: doc.title, isFinal: true, sha256: doc.sha256 },
          ipAddress: context.ip ?? null,
        });
      }

      return {
        status: "COMPLETE",
        paymentId: payment.id,
        verifiedAmountUsd: buyerCase.priceUsd,
        finalDocumentIds: createdFinalDocs.map((item) => item.id),
        message:
          "Payment confirmed and commitment marked Complete. The final password-protected documents are ready for the buyer.",
      };
    });
  } catch (error) {
    await deleteStoredKeys(storedKeys);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Staff: queue, detail, settings, notes, legal documents
// ---------------------------------------------------------------------------

export interface BuyerCaseListParams {
  q?: string;
  status?: string;
  queue?: string;
  assignedToId?: string;
  page?: number;
  pageSize?: number;
}

function caseQueueWhere(
  queue: string | undefined,
  q: string,
  assignedToId: string
): Prisma.BuyerReservationWhereInput {
  const and: Prisma.BuyerReservationWhereInput[] = [];
  if (q) {
    and.push({
      OR: [
        { id: { contains: q, mode: "insensitive" } },
        { residenceId: { contains: q, mode: "insensitive" } },
        { buyer: { name: { contains: q, mode: "insensitive" } } },
        { buyer: { email: { contains: q, mode: "insensitive" } } },
        { buyer: { buyerCode: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  if (assignedToId === "unassigned") and.push({ assignedToId: null });
  else if (assignedToId) and.push({ assignedToId });

  if (queue === "new") {
    and.push({ status: { in: ["REGISTERED", "PLEDGE_CREATED", "LEGAL_READ", "KYC_COMPLETED"] } });
  } else if (queue === "review") {
    and.push({ status: { in: ["AWAITING_REVIEW", "CHANGES_REQUESTED"] } });
  } else if (queue === "approved") {
    and.push({ status: "APPROVED" });
  } else if (queue === "payments") {
    and.push({ status: "PAYMENT_SENT" });
  } else if (queue === "kyc") {
    and.push({
      status: { in: ["LEGAL_READ", "KYC_COMPLETED", "AWAITING_REVIEW", "CHANGES_REQUESTED"] },
      documents: { some: { type: "KYC", status: "PENDING_REVIEW" } },
    });
  } else if (queue === "agreements") {
    and.push({
      status: { in: ["AWAITING_REVIEW", "CHANGES_REQUESTED"] },
      documents: { some: { type: "SIGNED_AGREEMENT", status: "PENDING_REVIEW", isFinal: false } },
    });
  } else if (queue === "complete") {
    and.push({ status: "COMPLETE" });
  }
  return and.length ? { AND: and } : {};
}

export async function listBuyerCasesForAdmin(actor: Actor, params: BuyerCaseListParams = {}) {
  assertPermission(actor, "manageBuyerReservations");
  const q = (params.q ?? "").trim().slice(0, 100);
  const assignedToId = (params.assignedToId ?? "").trim();
  const page = Math.max(1, Number.isFinite(params.page) ? Math.floor(params.page ?? 1) : 1);
  const pageSize = Math.min(
    50,
    Math.max(1, Number.isFinite(params.pageSize) ? Math.floor(params.pageSize ?? 10) : 10)
  );

  const where: Prisma.BuyerReservationWhereInput = {
    ...caseQueueWhere(params.queue, q, assignedToId),
    ...(params.status
      ? { status: params.status as Prisma.EnumBuyerReservationStatusFilter["equals"] }
      : {}),
  };

  const [total, cases, counts, staff] = await Promise.all([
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
        assignedToId: true,
        createdAt: true,
        updatedAt: true,
        buyer: {
          select: {
            id: true,
            name: true,
            email: true,
            buyerCode: true,
            phone: true,
            country: true,
            emailVerifiedAt: true,
          },
        },
        residence: { select: { id: true, floorLabel: true, bedrooms: true, status: true, priceUsd: true } },
        assignedTo: { select: { id: true, name: true } },
        documents: {
          select: { id: true, type: true, status: true, title: true, isFinal: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
        payments: {
          select: { id: true, status: true, amountUsd: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
        statusHistory: {
          select: { id: true, fromStatus: true, toStatus: true, reason: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    }),
    Promise.all([
      prisma.buyerReservation.count({ where: {} }),
      prisma.buyerReservation.count({ where: caseQueueWhere("new", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("review", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("approved", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("payments", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("kyc", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("agreements", "", "") }),
      prisma.buyerReservation.count({ where: caseQueueWhere("complete", "", "") }),
    ]),
    prisma.user.findMany({
      where: { isActive: true, role: { in: ["SUPER_ADMIN", "SALES_MANAGER"] } },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    cases,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    counts: {
      all: counts[0],
      new: counts[1],
      review: counts[2],
      approved: counts[3],
      payments: counts[4],
      kyc: counts[5],
      agreements: counts[6],
      complete: counts[7],
    },
    staff,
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
          firstName: true,
          lastName: true,
          email: true,
          buyerCode: true,
          phone: true,
          country: true,
          source: true,
          emailVerifiedAt: true,
          twoFactorEnabled: true,
          createdAt: true,
        },
      },
      residence: {
        select: {
          id: true,
          type: true,
          bedrooms: true,
          bathrooms: true,
          floorLabel: true,
          viewLabel: true,
          status: true,
          priceUsd: true,
        },
      },
      assignedTo: { select: { id: true, name: true } },
      documents: {
        orderBy: { createdAt: "desc" },
        select: {
          ...SAFE_BUYER_DOCUMENT_SELECT,
          reviewedBy: { select: { name: true } },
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
      legalAcknowledgements: {
        orderBy: { acknowledgedAt: "desc" },
        select: {
          id: true,
          legalDocumentId: true,
          documentVersion: true,
          acknowledgedAt: true,
          ipAddress: true,
          legalDocument: { select: { id: true, title: true, category: true, version: true } },
        },
      },
      payments: {
        orderBy: { createdAt: "desc" },
        include: {
          verifiedBy: { select: { name: true } },
          recordedBy: { select: { name: true } },
          evidenceDocument: { select: { id: true, originalName: true, title: true, status: true, reviewNote: true } },
        },
      },
    },
  });
  if (!buyerCase) throw new ApiError(404, "Buyer application not found.");
  return buyerCase;
}

export async function deleteBuyerAccountAndData(
  actor: Actor,
  buyerId: string,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const buyer = await prisma.$transaction(async (tx) => {
    const current = await tx.buyerAccount.findUnique({
      where: { id: buyerId },
      select: {
        id: true,
        name: true,
        email: true,
        invitationId: true,
        documents: { select: { privateKey: true } },
        reservations: {
          select: {
            id: true,
            status: true,
            residenceId: true,
            sourceEnquiryId: true,
            agreementSignatureKey: true,
            commitmentSignatureKey: true,
          },
        },
      },
    });
    if (!current) throw new ApiError(404, "Buyer account not found.");
    await tx.buyerAccount.update({
      where: { id: buyerId },
      data: { isActive: false, sessionVersion: { increment: 1 } },
      select: { id: true },
    });
    return current;
  });

  const caseIds = buyer.reservations.map((item) => item.id);
  const privateKeys = Array.from(
    new Set([
      ...buyer.documents.flatMap((document) => (document.privateKey ? [document.privateKey] : [])),
      ...buyer.reservations.flatMap((item) =>
        [item.agreementSignatureKey, item.commitmentSignatureKey].filter(
          (key): key is string => key !== null
        )
      ),
    ])
  );
  const fileDeletionFailures: unknown[] = [];
  for (const key of privateKeys) {
    try {
      await deleteBuyerDocument(key);
    } catch (error) {
      fileDeletionFailures.push(error);
    }
  }
  if (fileDeletionFailures.length > 0) {
    throw new ApiError(
      503,
      `The buyer account is disabled, but ${fileDeletionFailures.length} private file(s) could not be deleted. Retry the deletion to finish removing the account data.`
    );
  }

  const deletedAt = new Date();
  await prisma.$transaction(async (tx) => {
    const current = await tx.buyerAccount.findUnique({
      where: { id: buyerId },
      select: { id: true, name: true, email: true, invitationId: true },
    });
    if (!current) throw new ApiError(404, "Buyer account not found.");

    const residenceIds = Array.from(
      new Set(
        buyer.reservations
          .flatMap((item) =>
            item.residenceId && ["APPROVED", "PAYMENT_SENT"].includes(item.status)
              ? [item.residenceId]
              : []
          )
      )
    );
    for (const residenceId of residenceIds) {
      const anotherActiveReservation = await tx.buyerReservation.count({
        where: {
          residenceId,
          id: caseIds.length > 0 ? { notIn: caseIds } : undefined,
          status: {
            in: [
              "APPROVED",
              "PAYMENT_SENT",
              "APPROVED_TO_PROCEED",
              "RESERVATION_IN_PROGRESS",
              "PAYMENT_EVIDENCE_SUBMITTED",
              "PAYMENT_IN_PROGRESS",
              "PAYMENT_CONFIRMED",
            ],
          },
        },
      });
      if (anotherActiveReservation === 0) {
        const released = await tx.residence.updateMany({
          where: { id: residenceId, status: "RESERVED" },
          data: { status: "AVAILABLE" },
        });
        if (released.count === 1) {
          await logAudit(tx, {
            actor,
            entityType: "Residence",
            entityId: residenceId,
            action: "UPDATE",
            before: { status: "RESERVED" },
            after: { status: "AVAILABLE", reason: "Buyer account and active application deleted" },
            ipAddress: context.ip ?? null,
          });
        }
      }
    }

    if (caseIds.length > 0) {
      await tx.buyerPayment.deleteMany({ where: { reservationId: { in: caseIds } } });
    }
    await tx.buyerCaseNote.deleteMany({
      where: {
        OR: [
          ...(caseIds.length > 0 ? [{ reservationId: { in: caseIds } }] : []),
          { authorBuyerId: buyerId },
        ],
      },
    });
    await tx.buyerCaseStatusHistory.deleteMany({
      where: {
        OR: [
          ...(caseIds.length > 0 ? [{ reservationId: { in: caseIds } }] : []),
          { changedByBuyerId: buyerId },
        ],
      },
    });
    await tx.buyerDocument.deleteMany({ where: { buyerId } });
    await tx.buyerDocumentRequest.deleteMany({ where: { buyerId } });
    await tx.buyerReservation.deleteMany({ where: { buyerId } });
    await tx.buyerActivity.deleteMany({ where: { buyerId } });
    await tx.buyerRecoveryCode.deleteMany({ where: { buyerId } });
    await tx.buyerEmailToken.deleteMany({ where: { buyerId } });

    const invitationFilters: Prisma.BuyerInvitationWhereInput[] = [];
    if (current.invitationId) invitationFilters.push({ id: current.invitationId });
    const enquiryIds = buyer.reservations.flatMap((item) =>
      item.sourceEnquiryId ? [item.sourceEnquiryId] : []
    );
    if (enquiryIds.length > 0) invitationFilters.push({ enquiryId: { in: enquiryIds } });
    if (invitationFilters.length > 0) {
      await tx.buyerInvitation.updateMany({
        where: { OR: invitationFilters },
        data: {
          acceptedAt: null,
          revokedAt: deletedAt,
        },
      });
    }

    await logAudit(tx, {
      actor,
      entityType: "BuyerAccount",
      entityId: buyerId,
      action: "DELETE",
      before: {
        name: current.name,
        email: current.email,
        casesDeleted: caseIds.length,
        documentsDeleted: buyer.documents.length,
      },
      after: { deleted: true, enquiryPreserved: true },
      ipAddress: context.ip ?? null,
    });
    await tx.buyerAccount.delete({ where: { id: buyerId } });
  });

  return {
    id: buyerId,
    name: buyer.name,
    email: buyer.email,
    casesDeleted: caseIds.length,
    documentsDeleted: buyer.documents.length,
  };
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
      select: { id: true, buyerId: true, status: true, assignedToId: true, nextStep: true },
    });
    if (!current) throw new ApiError(404, "Buyer application not found.");

    if (input.assignedToId !== undefined && input.assignedToId !== null) {
      const staff = await tx.user.findUnique({
        where: { id: input.assignedToId },
        select: { id: true, isActive: true, role: true },
      });
      if (!staff || !staff.isActive || !["SUPER_ADMIN", "SALES_MANAGER"].includes(staff.role)) {
        throw new ApiError(422, "Assign cases only to an active sales manager or super admin.");
      }
    }

    const updated = await tx.buyerReservation.update({
      where: { id: caseId },
      data: {
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId } : {}),
        ...(input.nextStep !== undefined ? { nextStep: input.nextStep?.trim() || null } : {}),
      },
      select: { id: true, assignedToId: true, nextStep: true },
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
      before: { assignedToId: current.assignedToId, nextStep: current.nextStep },
      after: { assignedToId: updated.assignedToId, nextStep: updated.nextStep },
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
    if (!current) throw new ApiError(404, "Buyer application not found.");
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

export async function createLegalReviewReminder(
  actor: Actor,
  caseId: string,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  return prisma.$transaction(async (tx) => {
    const buyerCase = await tx.buyerReservation.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        buyerId: true,
        status: true,
        legalAcceptedAt: true,
        buyer: { select: { isActive: true, emailVerifiedAt: true } },
      },
    });
    if (!buyerCase) throw new ApiError(404, "Buyer application not found.");
    if (!buyerCase.buyer.isActive || !buyerCase.buyer.emailVerifiedAt) {
      throw new ApiError(409, "The buyer must have an active, verified account before you can send this reminder.");
    }
    if (buyerCase.status !== "PLEDGE_CREATED" || buyerCase.legalAcceptedAt) {
      throw new ApiError(409, "This application is no longer waiting for the buyer to review legal documents.");
    }
    const activeDocuments = await tx.buyerLegalDocument.count({ where: { isActive: true } });
    if (activeDocuments === 0) {
      throw new ApiError(409, "Publish at least one active legal document before reminding the buyer.");
    }

    const note = await tx.buyerCaseNote.create({
      data: {
        reservationId: caseId,
        authorUserId: actor.id,
        visibility: "BUYER",
        body: "Please sign in, open Legal documents, review the published documents, and confirm when you have read them.",
      },
      select: { id: true, visibility: true, body: true, createdAt: true },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId: buyerCase.buyerId,
        action: "LEGAL_REVIEW_REMINDER_SENT",
        entityType: "BuyerReservation",
        entityId: caseId,
        details: { noteId: note.id },
        ipAddress: context.ip ?? null,
      },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerCaseNote",
      entityId: note.id,
      action: "CREATE",
      after: { reservationId: caseId, visibility: "BUYER", kind: "LEGAL_REVIEW_REMINDER" },
      ipAddress: context.ip ?? null,
    });
    return note;
  });
}

const LEGAL_DOCUMENT_ADMIN_SELECT = {
  id: true,
  documentKey: true,
  category: true,
  version: true,
  title: true,
  description: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  sortOrder: true,
  isActive: true,
  effectiveAt: true,
  publishedAt: true,
  supersededAt: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { acknowledgements: true } },
} satisfies Prisma.BuyerLegalDocumentSelect;

export async function listLegalDocumentsForAdmin(actor: Actor) {
  assertPermission(actor, "manageBuyerReservations");
  return prisma.buyerLegalDocument.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: LEGAL_DOCUMENT_ADMIN_SELECT,
  });
}

export async function uploadLegalDocument(
  actor: Actor,
  file: { bytes: Buffer; filename: string; declaredMime?: string | null },
  rawMeta: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const meta = legalDocumentCreateSchema.parse(rawMeta);
  const validated = validateDocumentUpload({
    bytes: file.bytes,
    filename: file.filename,
    declaredMime: file.declaredMime,
    maxSizeMb: 25,
    allowedFormats: ["pdf"],
  });
  assertBuyerPortalReady();
  const effectiveAt = meta.effectiveAt ? new Date(meta.effectiveAt) : null;
  if (effectiveAt && Number.isNaN(effectiveAt.getTime())) {
    throw new ApiError(422, "Enter a valid effective date.");
  }
  const storedKeys: string[] = [];
  try {
    const key = await storeEncrypted(file.bytes);
    storedKeys.push(key);
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const isPublished = meta.isActive ?? true;
      let documentKey: string = randomUUID();
      let version = 1;
      let category: string = meta.category ?? "LEGAL";
      let sortOrder = meta.sortOrder ?? 0;
      if (meta.replaceDocumentId) {
        const previous = await tx.buyerLegalDocument.findUnique({
          where: { id: meta.replaceDocumentId },
          select: {
            id: true,
            documentKey: true,
            category: true,
            version: true,
            sortOrder: true,
          },
        });
        if (!previous) throw new ApiError(404, "The legal document to replace was not found.");
        documentKey = previous.documentKey ?? previous.id;
        version = previous.version + 1;
        category = meta.category ?? previous.category;
        sortOrder = meta.sortOrder ?? previous.sortOrder;
        if (isPublished) {
          await tx.buyerLegalDocument.updateMany({
            where: { documentKey, isActive: true },
            data: { isActive: false, supersededAt: now },
          });
        }
      }
      const created = await tx.buyerLegalDocument.create({
        data: {
          documentKey,
          category,
          version,
          title: meta.title,
          description: meta.description?.trim() || null,
          originalName: validated.safeName,
          privateKey: key,
          mimeType: validated.mime,
          sizeBytes: validated.sizeBytes,
          sortOrder,
          isActive: isPublished,
          effectiveAt,
          publishedAt: isPublished ? now : null,
          uploadedById: actor.id,
        },
        select: LEGAL_DOCUMENT_ADMIN_SELECT,
      });
      await logAudit(tx, {
        actor,
        entityType: "BuyerLegalDocument",
        entityId: created.id,
        action: "CREATE",
        after: {
          title: created.title,
          originalName: created.originalName,
          sizeBytes: created.sizeBytes,
          documentKey,
          version,
          category,
          isActive: isPublished,
          replaces: meta.replaceDocumentId ?? null,
        },
        ipAddress: context.ip ?? null,
      });
      return created;
    });
  } catch (error) {
    await deleteStoredKeys(storedKeys);
    throw error;
  }
}

export async function updateLegalDocument(
  actor: Actor,
  id: string,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = legalDocumentUpdateSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.buyerLegalDocument.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "Legal document not found.");
    const effectiveAt =
      input.effectiveAt !== undefined
        ? input.effectiveAt
          ? new Date(input.effectiveAt)
          : null
        : undefined;
    if (effectiveAt && Number.isNaN(effectiveAt.getTime())) {
      throw new ApiError(422, "Enter a valid effective date.");
    }
    if (input.isActive === true && existing.documentKey) {
      await tx.buyerLegalDocument.updateMany({
        where: { documentKey: existing.documentKey, id: { not: id }, isActive: true },
        data: { isActive: false, supersededAt: new Date() },
      });
    }
    const updated = await tx.buyerLegalDocument.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined
          ? {
              isActive: input.isActive,
              ...(input.isActive && !existing.publishedAt ? { publishedAt: new Date() } : {}),
              ...(input.isActive && existing.supersededAt ? { supersededAt: null } : {}),
            }
          : {}),
        ...(effectiveAt !== undefined ? { effectiveAt } : {}),
      },
      select: LEGAL_DOCUMENT_ADMIN_SELECT,
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerLegalDocument",
      entityId: id,
      action: "UPDATE",
      before: { title: existing.title, isActive: existing.isActive, sortOrder: existing.sortOrder },
      after: { title: updated.title, isActive: updated.isActive, sortOrder: updated.sortOrder },
      ipAddress: context.ip ?? null,
    });
    return updated;
  });
}

export async function deleteLegalDocument(
  actor: Actor,
  id: string,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const existing = await prisma.buyerLegalDocument.findUnique({
    where: { id },
    select: { id: true, title: true, originalName: true, privateKey: true, _count: { select: { acknowledgements: true } } },
  });
  if (!existing) throw new ApiError(404, "Legal document not found.");
  if (existing._count.acknowledgements > 0) {
    throw new ApiError(
      409,
      "This legal document has buyer acknowledgement records and must be kept. Unpublish it instead of deleting it."
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.buyerLegalDocument.delete({ where: { id } });
    await logAudit(tx, {
      actor,
      entityType: "BuyerLegalDocument",
      entityId: id,
      action: "DELETE",
      before: { title: existing.title, originalName: existing.originalName },
      ipAddress: context.ip ?? null,
    });
  });
  try {
    await deleteBuyerDocument(existing.privateKey);
  } catch {
    // The record is gone; an orphaned encrypted file is harmless.
  }
  return { id };
}

export const DOCUMENT_STATUS_LABELS = BUYER_DOCUMENT_STATUS_LABELS;
export function documentStatusLabel(status: string): string {
  return BUYER_DOCUMENT_STATUS_LABELS[status] ?? status;
}

// ---------------------------------------------------------------------------
// Staff: versioned reservation agreement templates
// ---------------------------------------------------------------------------

const AGREEMENT_TEMPLATE_ADMIN_SELECT = {
  id: true,
  version: true,
  title: true,
  body: true,
  status: true,
  notes: true,
  createdById: true,
  createdAt: true,
  publishedAt: true,
} satisfies Prisma.BuyerAgreementTemplateSelect;

const REQUIRED_TEMPLATE_TOKENS = [
  "{{BUYER_NAME}}",
  "{{RESIDENCE_ID}}",
  "{{COMMITTED_AMOUNT}}",
  "{{COMPANY_NAME}}",
];

export async function listAgreementTemplatesForAdmin(actor: Actor) {
  assertPermission(actor, "manageBuyerReservations");
  return prisma.buyerAgreementTemplate.findMany({
    orderBy: { version: "desc" },
    select: AGREEMENT_TEMPLATE_ADMIN_SELECT,
  });
}

export async function createAgreementTemplateDraft(
  actor: Actor,
  rawInput: unknown,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  const input = agreementTemplateDraftSchema.parse(rawInput);
  return prisma.$transaction(async (tx) => {
    const latest = await tx.buyerAgreementTemplate.findFirst({
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const created = await tx.buyerAgreementTemplate.create({
      data: {
        version: (latest?.version ?? 0) + 1,
        title: input.title ?? "Reservation Agreement",
        body: input.body,
        status: "DRAFT",
        notes: input.notes?.trim() || null,
        createdById: actor.id,
      },
      select: AGREEMENT_TEMPLATE_ADMIN_SELECT,
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerAgreementTemplate",
      entityId: created.id,
      action: "CREATE",
      after: { version: created.version, status: created.status, chars: created.body.length },
      ipAddress: context.ip ?? null,
    });
    return created;
  });
}

export async function publishAgreementTemplate(
  actor: Actor,
  id: string,
  context: { ip?: string | null } = {}
) {
  assertPermission(actor, "manageBuyerReservations");
  return prisma.$transaction(async (tx) => {
    const current = await tx.buyerAgreementTemplate.findUnique({
      where: { id },
      select: { id: true, version: true, body: true, status: true },
    });
    if (!current) throw new ApiError(404, "Agreement template version not found.");
    if (current.status === "PUBLISHED") {
      throw new ApiError(409, "This agreement template version is already published.");
    }
    if (current.status !== "DRAFT") {
      throw new ApiError(409, "Only a draft agreement template can be published.");
    }
    const missingTokens = REQUIRED_TEMPLATE_TOKENS.filter((token) => !current.body.includes(token));
    if (missingTokens.length > 0) {
      throw new ApiError(
        422,
        `The agreement template must include these placeholders: ${missingTokens.join(", ")}.`
      );
    }
    const now = new Date();
    await tx.buyerAgreementTemplate.updateMany({
      where: { status: "PUBLISHED", id: { not: id } },
      data: { status: "SUPERSEDED" },
    });
    const published = await tx.buyerAgreementTemplate.update({
      where: { id },
      data: { status: "PUBLISHED", publishedAt: now },
      select: AGREEMENT_TEMPLATE_ADMIN_SELECT,
    });
    await tx.buyerPortalSettings.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        companyName: DEFAULT_COMPANY_NAME,
        instrumentDescription: DEFAULT_INSTRUMENT,
        purposeOfFunds: DEFAULT_PURPOSE_OF_FUNDS,
        agreementTemplate: published.body,
        updatedById: actor.id,
      },
      update: { agreementTemplate: published.body, updatedById: actor.id },
    });
    await logAudit(tx, {
      actor,
      entityType: "BuyerAgreementTemplate",
      entityId: id,
      action: "PUBLISH",
      before: { status: current.status, version: current.version },
      after: { status: "PUBLISHED", version: current.version },
      ipAddress: context.ip ?? null,
    });
    return published;
  });
}
