import { NextResponse } from "next/server";
import { getBuyerSessionActor } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  createQrDataUrl,
  createTwoFactorUri,
  decryptTwoFactorSecret,
  encryptTwoFactorSecret,
  newTwoFactorSecret,
} from "@/lib/buyer-security";

export async function GET() {
  try {
    const buyer = await getBuyerSessionActor();
    if (!buyer) throw new ApiError(401, "Buyer sign-in required");
    if (buyer.twoFactorEnabled) throw new ApiError(409, "Two-factor authentication is already enabled.");

    const account = await prisma.buyerAccount.findUnique({
      where: { id: buyer.id },
      select: { pendingTwoFactorSecret: true },
    });
    if (!account) throw new ApiError(401, "Buyer account is no longer available.");

    if (!account.pendingTwoFactorSecret) {
      const generatedSecret = newTwoFactorSecret();
      await prisma.buyerAccount.updateMany({
        where: { id: buyer.id, twoFactorEnabled: false, pendingTwoFactorSecret: null },
        data: { pendingTwoFactorSecret: encryptTwoFactorSecret(generatedSecret) },
      });
    }

    const refreshedAccount = await prisma.buyerAccount.findUnique({
      where: { id: buyer.id },
      select: { pendingTwoFactorSecret: true, twoFactorEnabled: true },
    });
    if (!refreshedAccount || refreshedAccount.twoFactorEnabled || !refreshedAccount.pendingTwoFactorSecret) {
      throw new ApiError(409, "Two-factor setup changed. Refresh and try again.");
    }

    const secret = decryptTwoFactorSecret(refreshedAccount.pendingTwoFactorSecret);
    const uri = createTwoFactorUri(buyer.email, secret);
    return NextResponse.json({
      qrCodeDataUrl: await createQrDataUrl(uri),
      secret,
      accountLabel: buyer.email,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
