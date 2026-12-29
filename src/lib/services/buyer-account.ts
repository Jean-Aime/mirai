import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertBuyerPortalReady } from "../buyer-config";
import { sendBuyerEmail } from "../email";
import {
  createBuyerEmailOtp,
  createBuyerActionToken,
  hashBuyerEmailOtp,
  hashBuyerActionToken,
} from "../buyer-security";
import {
  buyerEmailSchema,
  buyerEmailOtpSchema,
  buyerPasswordResetSchema,
  buyerRegisterSchema,
  buyerTokenSchema,
} from "../buyer-validators";

const VERIFY_OTP_TTL_MS = 10 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

type Db = Prisma.TransactionClient;

async function issueEmailToken(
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

async function issueEmailOtp(tx: Db, buyerId: string): Promise<string> {
  const now = new Date();
  await tx.buyerEmailToken.deleteMany({ where: { buyerId, type: "VERIFY_EMAIL" } });
  const code = createBuyerEmailOtp();
  await tx.buyerEmailToken.create({
    data: {
      buyerId,
      type: "VERIFY_EMAIL",
      tokenHash: hashBuyerEmailOtp(buyerId, code),
      expiresAt: new Date(now.getTime() + VERIFY_OTP_TTL_MS),
    },
  });
  return code;
}

async function sendEmailVerificationCode(
  email: string,
  code: string,
  subject: string
): Promise<{ transport: "resend" | "local-outbox" }> {
  return sendBuyerEmail({
    to: email,
    subject,
    text: `Your MIRAI email verification code is:\n\n${code}\n\nEnter this code on the registration page within 10 minutes. Do not share it with anyone. If you did not request this, ignore this email.`,
  });
}

export interface RegisterResult {
  message: string;
  devVerifyCode?: string;
}

export interface PasswordResetRequestResult {
  message: string;
  devResetUrl?: string;
}

/**
 * Public buyer registration. Creates an unverified account and a DRAFT case.
 * No identity, purchase approval or reservation state is granted here.
 */
export async function registerBuyer(
  rawInput: unknown,
  context: { ip?: string | null }
): Promise<RegisterResult> {
  assertBuyerPortalReady();
  const input = buyerRegisterSchema.parse(rawInput);
  const genericMessage =
    "If this email can be registered, we sent a verification code. Enter it to verify your email before signing in.";

  const existing = await prisma.buyerAccount.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, emailVerifiedAt: true, isActive: true },
  });

  if (existing) {
    if (!existing.emailVerifiedAt && existing.isActive) {
      const code = await prisma.$transaction((tx) =>
        issueEmailOtp(tx, existing.id)
      );
      const transport = await sendEmailVerificationCode(
        existing.email,
        code,
        "Your MIRAI email verification code"
      );
      return {
        message: genericMessage,
        ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
          ? { devVerifyCode: code }
          : {}),
      };
    }
    return { message: genericMessage };
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const code = await prisma.$transaction(async (tx) => {
    const created = await tx.buyerAccount.create({
      data: {
        email: input.email,
        name: input.name,
        phone: input.phone?.trim() || null,
        country: input.country?.trim() || null,
        passwordHash,
        emailVerifiedAt: null,
      },
      select: { id: true },
    });
    const buyerCase = await tx.buyerReservation.create({
      data: { buyerId: created.id, status: "DRAFT" },
      select: { id: true },
    });
    await tx.buyerCaseStatusHistory.create({
      data: {
        reservationId: buyerCase.id,
        fromStatus: null,
        toStatus: "DRAFT",
        changedByBuyerId: created.id,
        reason: "Account created",
      },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId: created.id,
        action: "ACCOUNT_REGISTERED",
        entityType: "BuyerReservation",
        entityId: buyerCase.id,
        ipAddress: context.ip ?? null,
      },
    });
    return issueEmailOtp(tx, created.id);
  });

  const transport = await sendEmailVerificationCode(
    input.email,
    code,
    "Your MIRAI email verification code"
  );

  return {
    message: genericMessage,
    ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
      ? { devVerifyCode: code }
      : {}),
  };
}

export async function verifyBuyerEmailOtp(
  rawInput: unknown,
  context: { ip?: string | null }
): Promise<{ message: string }> {
  assertBuyerPortalReady();
  const { email, code } = buyerEmailOtpSchema.parse(rawInput);
  const buyer = await prisma.buyerAccount.findUnique({
    where: { email },
    select: { id: true, isActive: true, emailVerifiedAt: true },
  });
  if (!buyer || !buyer.isActive) {
    throw new ApiError(410, "This verification code is invalid or has expired. Request a new code.");
  }
  if (buyer.emailVerifiedAt) return { message: "Your email is already verified. You can sign in." };

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const record = await tx.buyerEmailToken.findUnique({
      where: { tokenHash: hashBuyerEmailOtp(buyer.id, code) },
      select: { id: true, buyerId: true, type: true, expiresAt: true, usedAt: true },
    });
    if (
      !record ||
      record.buyerId !== buyer.id ||
      record.type !== "VERIFY_EMAIL" ||
      record.usedAt ||
      record.expiresAt <= now
    ) {
      throw new ApiError(410, "This verification code is invalid or has expired. Request a new code.");
    }

    const claimed = await tx.buyerEmailToken.updateMany({
      where: { id: record.id, buyerId: buyer.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw new ApiError(410, "This verification code was already used. Request a new code.");
    }
    await tx.buyerAccount.update({
      where: { id: buyer.id },
      data: { emailVerifiedAt: now },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId: buyer.id,
        action: "EMAIL_VERIFIED",
        ipAddress: context.ip ?? null,
      },
    });
  });

  return { message: "Your email is verified. You can sign in." };
}

export async function verifyBuyerEmail(
  rawToken: unknown,
  context: { ip?: string | null }
): Promise<{ message: string }> {
  assertBuyerPortalReady();
  const { token } = buyerTokenSchema.parse({ token: rawToken });
  const tokenHash = hashBuyerActionToken(token);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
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
    await tx.buyerAccount.update({
      where: { id: record.buyerId },
      data: { emailVerifiedAt: record.buyer.emailVerifiedAt ?? now },
    });
    await tx.buyerActivity.create({
      data: {
        buyerId: record.buyerId,
        action: "EMAIL_VERIFIED",
        ipAddress: context.ip ?? null,
      },
    });
  });

  return { message: "Your email address is verified. You can sign in." };
}

export async function resendBuyerVerification(
  rawEmail: unknown,
  context: { ip?: string | null }
): Promise<RegisterResult> {
  assertBuyerPortalReady();
  const { email } = buyerEmailSchema.parse(rawEmail);
  const genericMessage =
    "If an unverified account exists for this email, we sent a new verification code.";

  const buyer = await prisma.buyerAccount.findUnique({
    where: { email },
    select: { id: true, email: true, isActive: true, emailVerifiedAt: true },
  });
  if (!buyer || !buyer.isActive || buyer.emailVerifiedAt) return { message: genericMessage };

  const code = await prisma.$transaction((tx) =>
    issueEmailOtp(tx, buyer.id)
  );
  const transport = await sendEmailVerificationCode(
    buyer.email,
    code,
    "Your new MIRAI email verification code"
  );
  return {
    message: genericMessage,
    ...(process.env.NODE_ENV !== "production" && transport.transport === "local-outbox"
      ? { devVerifyCode: code }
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
    issueEmailToken(tx, buyer.id, "PASSWORD_RESET", RESET_TTL_MS)
  );
  const resetUrl = `${context.baseUrl}/account/reset-password?token=${encodeURIComponent(token)}`;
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
