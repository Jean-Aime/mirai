import { NextResponse } from "next/server";
import { z } from "zod";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { clientIpFromHeaders } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { hashBuyerInvitationToken } from "@/lib/buyer-security";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    if (process.env.NODE_ENV !== "development") {
      throw new ApiError(503, "Buyer invitations are available only in the local development environment.");
    }
    const { token } = schema.parse(await readJson(request));
    const ipAddress = clientIpFromHeaders(request.headers);
    const limited = await rateLimit(`buyer-invite-preview:${ipAddress}`, 15, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many invitation checks. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }

    const invitation = await prisma.buyerInvitation.findUnique({
      where: { tokenHash: hashBuyerInvitationToken(token) },
      select: {
        email: true,
        name: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        enquiry: { select: { crmStatus: true } },
      },
    });
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt <= new Date() ||
      invitation.enquiry.crmStatus !== "RESERVATION_DISCUSSED"
    ) {
      throw new ApiError(410, "This invitation is invalid or has expired. Ask the MIRAI team for a new link.");
    }

    return NextResponse.json({
      email: invitation.email,
      name: invitation.name,
      expiresAt: invitation.expiresAt,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
