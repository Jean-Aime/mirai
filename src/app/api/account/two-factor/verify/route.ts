import { NextResponse } from "next/server";
import { z } from "zod";
import { getBuyerSessionActor, clientIpFromHeaders } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { decryptTwoFactorSecret, generateRecoveryCodes, validateTotp } from "@/lib/buyer-security";
import { rateLimit } from "@/lib/rate-limit";

const verifySchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.") });

export async function POST(request: Request) {
  try {
    const buyer = await getBuyerSessionActor();
    if (!buyer) throw new ApiError(401, "Buyer sign-in required");
    if (buyer.twoFactorEnabled) throw new ApiError(409, "Two-factor authentication is already enabled.");

    const ipAddress = clientIpFromHeaders(request.headers);
    const [accountLimit, ipLimit] = await Promise.all([
      rateLimit(`buyer-2fa-setup:${buyer.id}`, 5, 10 * 60 * 1000),
      rateLimit(`buyer-2fa-setup-ip:${ipAddress}`, 15, 10 * 60 * 1000),
    ]);
    if (!accountLimit.success || !ipLimit.success) {
      const retryAfterSeconds = Math.max(accountLimit.retryAfterSeconds, ipLimit.retryAfterSeconds);
      return NextResponse.json(
        { error: "Too many verification attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    const { code } = verifySchema.parse(await readJson(request));
    const account = await prisma.buyerAccount.findUnique({
      where: { id: buyer.id },
      select: { pendingTwoFactorSecret: true, lastTwoFactorStep: true },
    });
    if (!account?.pendingTwoFactorSecret) {
      throw new ApiError(409, "Start two-factor setup before verifying a code.");
    }

    const secret = decryptTwoFactorSecret(account.pendingTwoFactorSecret);
    const acceptedStep = validateTotp(secret, code, account.lastTwoFactorStep);
    if (acceptedStep === null) throw new ApiError(422, "That code is invalid or has already been used.");

    const { codes, hashes } = generateRecoveryCodes();
    await prisma.$transaction(async (transaction) => {
      const enabled = await transaction.buyerAccount.updateMany({
        where: {
          id: buyer.id,
          twoFactorEnabled: false,
          pendingTwoFactorSecret: account.pendingTwoFactorSecret,
          lastTwoFactorStep: account.lastTwoFactorStep,
        },
        data: {
          twoFactorEnabled: true,
          twoFactorSecretEncrypted: account.pendingTwoFactorSecret,
          pendingTwoFactorSecret: null,
          lastTwoFactorStep: acceptedStep,
        },
      });
      if (enabled.count !== 1) {
        throw new ApiError(409, "Two-factor setup changed. Refresh and try again.");
      }

      await transaction.buyerRecoveryCode.createMany({
        data: hashes.map((codeHash) => ({ buyerId: buyer.id, codeHash })),
      });
      await transaction.buyerActivity.create({
        data: {
          buyerId: buyer.id,
          action: "TWO_FACTOR_ENABLED",
          ipAddress,
        },
      });
    });

    return NextResponse.json({
      recoveryCodes: codes,
      message: "Two-factor authentication is enabled. Save these recovery codes; they are shown only once.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
