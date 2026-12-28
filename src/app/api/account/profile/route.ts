import { NextResponse } from "next/server";
import { z } from "zod";
import { requireBuyerActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(40).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
});

export async function PATCH(request: Request) {
  try {
    const buyer = await requireBuyerActor();
    const input = profileSchema.parse(await readJson(request));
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
