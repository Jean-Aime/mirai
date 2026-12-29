import { NextResponse } from "next/server";
import { requireBuyerActor, clientIpFromHeaders } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { buyerProfileSchema } from "@/lib/buyer-validators";

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-profile-update:${buyer.id}`, 30, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many updates. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const input = buyerProfileSchema.parse(await readJson(request));
    await prisma.$transaction(async (transaction) => {
      await transaction.buyerAccount.update({
        where: { id: buyer.id },
        data: {
          name: input.name,
          phone: input.phone?.trim() || null,
          country: input.country?.trim() || null,
        },
      });
      await transaction.buyerActivity.create({
        data: {
          buyerId: buyer.id,
          action: "PROFILE_UPDATED",
          ipAddress: clientIpFromHeaders(request.headers),
        },
      });
    });
    return NextResponse.json({ message: "Profile updated." });
  } catch (error) {
    return jsonError(error);
  }
}
