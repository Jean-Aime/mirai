import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertBuyerPortalReady } from "../buyer-config";
import { sendBuyerEmail } from "../email";
import { notifyBuyerCaseUpdate } from "../buyer-notifications";
import {
  createBuyerActionToken,
  createBuyerCode,
  hashBuyerActionToken,
} from "../buyer-security";
import { REFERRAL_SOURCES, TERMINAL_CASE_STATUSES } from "../buyer-workflow";
import {
  buyerEmailSchema,
  buyerPasswordResetSchema,
  buyerRegisterSchema,
  buyerTokenSchema,
} from "../buyer-validators";

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

type Db = Prisma.TransactionClient;

async function issueActionToken(
  tx: Db,
  buyerId: string,
  type: "VERIFY_EMAIL" | "PASSWORD_RESET",
  ttlMs: number
): Promise<string> {
  const now = new Date();
  await tx.buyerEmailToken.updateMany({
    where: { buyerId, type, usedAt: null },
    data: { usedAt: now },
  });
  const token = createBuyerActionToken();
  await tx.buyerEmailToken.create({
    data: {
      buyerId,
      type,
      tokenHash: hashBuyerActionToken(token),
      expiresAt: new Date(now.getTime() + ttlMs),
    },
  });
  return token;
}

async function generateUniqueBuyerCode(tx: Db): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = createBuyerCode();
    const clash = await tx.buyerAccount.findUnique({ where: { buyerCode: code }, select: { id: true } });
    if (!clash) return code;
  }
  throw new ApiError(500, "A Buyer ID could not be generated. Please try again.");
}

function sourceLabel(source: string, other?: string): string {
  const match = REFERRAL_SOURCES.find((item) => item.value === source);
  const base = match?.label ?? "Other";
  const extra = (other ?? "").trim();
  return source === "OTHER" && extra ? `Other — ${extra}` : base;
}

function portalLink(baseUrl: string, path: string): string {
  const origin = (baseUrl ?? "").trim().replace(/\/$/, "");
  if (!origin) {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(503, "APP_BASE_URL must be configured before generating account links.");
    }
    return `http://localhost:3000${path}`;
  }
  return `${origin}${path}`;
}

export interface RegisterResult {
  message: string;
  devVerifyUrl?: string;
}

export interface PasswordResetRequestResult {
  message: string;
  devResetUrl?: string;
}

async function sendVerificationEmail(
  email: string,
  verifyUrl: string,
  subject: string
): Promise<{ transport: "resend" | "local-outbox" }> {
  return sendBuyerEmail({
    to: email,
    subject,
    text: `Verify your email address — MIRAI\n\nPress the link below to verify your email address and activate your MIRAI commitment. The link expires in 24 hours.\n\n${verifyUrl}\n\nAfter verification, sign in to your buyer portal where your commitment is ready. You will read the legal documents, upload a KYC identity document (or skip it), sign your Reservation Agreement and wait for staff review.\n\nIf you did not create this account, ignore this email. Do not share this link with anyone.`,
  });
}

/**
 * Public buyer registration. Creates an unverified account and a REGISTERED
 * application for the chosen residence. No identity, commitment, reservation,
 * payment or ownership state is granted here.
 */
export async function registerBuyer(
  rawInput: unknown,
  context: { ip?: string | null; baseUrl: string }
): Promise<RegisterResult> {
  assertBuyerPortalReady();
  const input = buyerRegisterSchema.parse(rawInput);
  const genericMessage =
    "If this email can be registered, we sent a verification link. Open the link in the email (valid for 24 hours) to activate your commitment, then sign in.";

  const existing = await prisma.buyerAccount.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, emailVerifiedAt: true, isActive: true },
  });

  if (existing) {
    if (!existing.emailVerifiedAt && existing.isActive) {
      const token = await prisma.$transaction((tx) =>
        issueActionToken(tx, existing.id, "VERIFY_EMAIL", VERIFY_TTL_MS)
      );
      const verifyUrl = portalLink(context.baseUrl, `/account/verify-email?token=${encodeURIComponent(token)}`);
      const transport = await sendVerificationEmail(
        existing.email,
        verifyUrl,
        "Verify your email address — MIRAI"
      );
      return {
        message: genericMessage,
        ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
          ? { devVerifyUrl: verifyUrl }
          : {}),
      };
    }
    return { message: genericMessage };
  }

  const residence = await prisma.residence.findUnique({
    where: { id: input.residenceId },
    select: { id: true, status: true, priceUsd: true },
  });
  if (!residence) throw new ApiError(422, "The selected residence was not found. Choose another residence.");
  if (residence.status !== "AVAILABLE" || residence.priceUsd === null || residence.priceUsd <= 0) {
    throw new ApiError(
      409,
      "This residence is not available for a new commitment. Refresh the page and choose another residence."
    );
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const fullName = `${input.firstName} ${input.lastName}`.trim();
  const source = sourceLabel(input.source, input.sourceOther);

  const { token, caseId } = await prisma.$transaction(async (tx) => {
    const created = await tx.buyerAccount.create({
      data: {
        email: input.email,
        name: fullName,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        country: input.country,
        source,
        passwordHash,
        emailVerifiedAt: null,
      },
      select: { id: true },
    });
    const application = await tx.buyerReservation.create({
      data: {
        buyerId: created.id,
        residenceId: residence.id,
        priceUsd: residence.priceUsd,
        currency: "USD",
        status: "REGISTERED",
        requestedAt: new Date(),
      },
      select: { id: true },
    });
    await tx.buyerCaseStatusHistory.create({
      data: {
        reservationId: application.id,
        fromStatus: null,
        toStatus: "REGISTERED",
        changedByBuyerId: created.id,
        reason: "Registration form submitted",
      },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId: created.id,
        action: "ACCOUNT_REGISTERED",
        entityType: "BuyerReservation",
        entityId: application.id,
        ipAddress: context.ip ?? null,
      },
    });
    const verifyToken = await issueActionToken(tx, created.id, "VERIFY_EMAIL", VERIFY_TTL_MS);
    return { token: verifyToken, caseId: application.id };
  });

  const verifyUrl = portalLink(context.baseUrl, `/account/verify-email?token=${encodeURIComponent(token)}`);
  const transport = await sendVerificationEmail(input.email, verifyUrl, "Verify your email address — MIRAI");
  await notifyBuyerCaseUpdate({
    caseId,
    audience: "staff",
    subject: "New MIRAI buyer registration",
    message: `A new buyer registered: ${fullName} (${input.email}), residence ${residence.id}. They must verify their email before the application moves to Commitment created.`,
  });

  return {
    message: genericMessage,
    ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
      ? { devVerifyUrl: verifyUrl }
      : {}),
  };
}

interface FinalizedVerification {
  buyerId: string;
  email: string;
  name: string;
  buyerCode: string;
  caseId: string;
}

/**
 * Mark the email verified, create the 8-character Buyer ID if missing, and
 * move the REGISTERED application to PLEDGE_CREATED (the system "pledge
 * created" stage). Must run inside a transaction.
 */
async function finalizeEmailVerification(tx: Db, buyerId: string): Promise<FinalizedVerification> {
  const buyer = await tx.buyerAccount.findUnique({
    where: { id: buyerId },
    select: { id: true, email: true, name: true, emailVerifiedAt: true, buyerCode: true, isActive: true },
  });
  if (!buyer || !buyer.isActive) {
    throw new ApiError(410, "This account is not active.");
  }

  let buyerCode = buyer.buyerCode;
  if (!buyerCode) {
    buyerCode = await generateUniqueBuyerCode(tx);
  }
  const now = new Date();
  await tx.buyerAccount.update({
    where: { id: buyer.id },
    data: {
      emailVerifiedAt: buyer.emailVerifiedAt ?? now,
      buyerCode,
    },
  });

  const activeCase = await tx.buyerReservation.findFirst({
    where: { buyerId: buyer.id, status: { notIn: TERMINAL_CASE_STATUSES } },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true },
  });

  let caseId: string;
  if (!activeCase) {
    const created = await tx.buyerReservation.create({
      data: { buyerId: buyer.id, status: "PLEDGE_CREATED", currency: "USD" },
      select: { id: true },
    });
    caseId = created.id;
    await tx.buyerCaseStatusHistory.create({
      data: {
        reservationId: caseId,
        fromStatus: null,
        toStatus: "PLEDGE_CREATED",
        changedByBuyerId: buyer.id,
        reason: "Email verified — commitment created",
      },
    });
  } else if (activeCase.status === "REGISTERED") {
    caseId = activeCase.id;
    await tx.buyerReservation.update({
      where: { id: caseId },
      data: { status: "PLEDGE_CREATED" },
    });
    await tx.buyerCaseStatusHistory.create({
      data: {
        reservationId: caseId,
        fromStatus: "REGISTERED",
        toStatus: "PLEDGE_CREATED",
        changedByBuyerId: buyer.id,
        reason: "Email verified — commitment created",
      },
    });
  } else {
    caseId = activeCase.id;
  }

  await tx.buyerActivity.create({
    data: {
      buyerId: buyer.id,
      action: "EMAIL_VERIFIED",
      entityType: "BuyerAccount",
      entityId: buyer.id,
    },
  });
  if (!activeCase || activeCase.status === "REGISTERED") {
    await tx.buyerActivity.create({
      data: {
        buyerId: buyer.id,
        action: "PLEDGE_CREATED",
        entityType: "BuyerReservation",
        entityId: caseId,
        details: { buyerCodeIssued: true },
      },
    });
  }

  return { buyerId: buyer.id, email: buyer.email, name: buyer.name, buyerCode, caseId };
}

async function sendPledgeCreatedEmail(
  verification: FinalizedVerification,
  baseUrl: string
): Promise<void> {
  try {
    await sendBuyerEmail({
      to: verification.email,
      subject: "Your MIRAI commitment is ready — your Buyer ID",
      text: `Hello ${verification.name},\n\nYour email address is verified and your MIRAI commitment has been created.\n\nYour Buyer ID is: ${verification.buyerCode}\n\nKeep this Buyer ID private. It is shown on your dashboard and is also the password for your final PDF documents. Do not share it with anyone.\n\nSign in to your buyer portal to continue:\n${portalLink(baseUrl, "/account")}\n\nNext steps: read the legal documents, upload a KYC identity document (or skip it), then sign your Reservation Agreement.\n\nFor your security, this email does not confirm identity, a reservation or a payment.`,
    });
  } catch (error) {
    console.error("Pledge-created email could not be sent:", error);
  }
}

export async function verifyBuyerEmail(
  rawToken: unknown,
  context: { ip?: string | null; baseUrl: string }
): Promise<{ message: string }> {
  assertBuyerPortalReady();
  const { token } = buyerTokenSchema.parse({ token: rawToken });
  const tokenHash = hashBuyerActionToken(token);
  const now = new Date();

  const verification = await prisma.$transaction(async (tx) => {
    const record = await tx.buyerEmailToken.findUnique({
      where: { tokenHash },
      include: {
        buyer: { select: { id: true, email: true, isActive: true, emailVerifiedAt: true } },
      },
    });
    if (
      !record ||
      record.type !== "VERIFY_EMAIL" ||
      record.usedAt ||
      record.expiresAt <= now ||
      !record.buyer.isActive
    ) {
      throw new ApiError(
        410,
        "This verification link is invalid or has expired. Request a new verification email."
      );
    }

    const claimed = await tx.buyerEmailToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw new ApiError(410, "This verification link was already used.");
    }
    return finalizeEmailVerification(tx, record.buyerId);
  });

  await sendPledgeCreatedEmail(verification, context.baseUrl);
  return {
    message:
      "Your email address is verified and your commitment is ready. Sign in with your email and password to continue.",
  };
}

export async function resendBuyerVerification(
  rawEmail: unknown,
  context: { ip?: string | null; baseUrl: string }
): Promise<RegisterResult> {
  assertBuyerPortalReady();
  const { email } = buyerEmailSchema.parse(rawEmail);
  const genericMessage =
    "If an unverified account exists for this email, we sent a new verification link valid for 24 hours.";

  const buyer = await prisma.buyerAccount.findUnique({
    where: { email },
    select: { id: true, email: true, isActive: true, emailVerifiedAt: true },
  });
  if (!buyer || !buyer.isActive || buyer.emailVerifiedAt) return { message: genericMessage };

  const token = await prisma.$transaction((tx) =>
    issueActionToken(tx, buyer.id, "VERIFY_EMAIL", VERIFY_TTL_MS)
  );
  const verifyUrl = portalLink(context.baseUrl, `/account/verify-email?token=${encodeURIComponent(token)}`);
  const transport = await sendVerificationEmail(buyer.email, verifyUrl, "Your new MIRAI verification link");
  return {
    message: genericMessage,
    ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
      ? { devVerifyUrl: verifyUrl }
      : {}),
  };
}

export async function requestBuyerPasswordReset(
  rawEmail: unknown,
  context: { ip?: string | null; baseUrl: string }
): Promise<PasswordResetRequestResult> {
  assertBuyerPortalReady();
  const { email } = buyerEmailSchema.parse(rawEmail);
  const genericMessage =
    "If an active account exists for this email, we sent a password reset link that expires in 60 minutes.";

  const buyer = await prisma.buyerAccount.findUnique({
    where: { email },
    select: { id: true, email: true, isActive: true },
  });
  if (!buyer || !buyer.isActive) return { message: genericMessage };

  const token = await prisma.$transaction((tx) =>
    issueActionToken(tx, buyer.id, "PASSWORD_RESET", RESET_TTL_MS)
  );
  const resetUrl = portalLink(context.baseUrl, `/account/reset-password?token=${encodeURIComponent(token)}`);
  const transport = await sendBuyerEmail({
    to: buyer.email,
    subject: "Reset your MIRAI buyer account password",
    text: `Use this one-time link within 60 minutes to choose a new password:\n\n${resetUrl}\n\nIf you did not request a password reset, ignore this email. Your password has not changed.`,
  });
  return {
    message: genericMessage,
    ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
      ? { devResetUrl: resetUrl }
      : {}),
  };
}

export async function resetBuyerPassword(
  rawInput: unknown,
  context: { ip?: string | null }
): Promise<{ message: string }> {
  assertBuyerPortalReady();
  const input = buyerPasswordResetSchema.parse(rawInput);
  const tokenHash = hashBuyerActionToken(input.token);
  const now = new Date();
  const passwordHash = await bcrypt.hash(input.password, 12);

  await prisma.$transaction(async (tx) => {
    const record = await tx.buyerEmailToken.findUnique({
      where: { tokenHash },
      include: { buyer: { select: { id: true, isActive: true } } },
    });
    if (
      !record ||
      record.type !== "PASSWORD_RESET" ||
      record.usedAt ||
      record.expiresAt <= now ||
      !record.buyer.isActive
    ) {
      throw new ApiError(410, "This reset link is invalid or has expired. Request a new one.");
    }
    const claimed = await tx.buyerEmailToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw new ApiError(410, "This reset link was already used.");
    }
    await tx.buyerEmailToken.updateMany({
      where: { buyerId: record.buyerId, usedAt: null },
      data: { usedAt: now },
    });
    await tx.buyerAccount.update({
      where: { id: record.buyerId },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId: record.buyerId,
        action: "PASSWORD_RESET",
        ipAddress: context.ip ?? null,
      },
    });
  });

  return { message: "Your password was reset. Sign in with the new password." };
}
