import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";
import { clientIpFromHeaders } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { createBuyerCode, hashBuyerInvitationToken } from "@/lib/buyer-security";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  name: z.string().trim().min(2).max(100),
  password: z.string().min(12).max(72).refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password must be at most 72 UTF-8 bytes."
  ),
});

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    if (process.env.NODE_ENV !== "development") {
      throw new ApiError(503, "Buyer invitations are available only in the local development environment.");
    }

    const input = schema.parse(await readJson(request));
    const ipAddress = clientIpFromHeaders(request.headers);
    const limited = await rateLimit(`buyer-invite-accept:${ipAddress}`, 5, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many invitation attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }

    const tokenHash = hashBuyerInvitationToken(input.token);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const buyer = await prisma.$transaction(async (transaction) => {
      const invitation = await transaction.buyerInvitation.findUnique({
        where: { tokenHash },
        include: {
          enquiry: {
            select: { id: true, intent: true, unitId: true, crmStatus: true },
          },
        },
      });
      const now = new Date();
      if (
        !invitation ||
        invitation.acceptedAt ||
        invitation.revokedAt ||
        invitation.expiresAt <= now ||
        invitation.enquiry.crmStatus !== "RESERVATION_DISCUSSED"
      ) {
        throw new ApiError(410, "This invitation is invalid or has expired. Ask the MIRAI team for a new link.");
      }

      const claimed = await transaction.buyerInvitation.updateMany({
        where: {
          id: invitation.id,
          tokenHash,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { acceptedAt: now },
      });
      if (claimed.count !== 1) {
        throw new ApiError(410, "This invitation has already been used or has expired.");
      }

      const nameParts = input.name.trim().split(/\s+/);
      const firstName = nameParts[0] ?? input.name.trim();
      const lastName = nameParts.slice(1).join(" ") || firstName;
      let buyerCode: string | null = null;
      for (let attempt = 0; attempt < 10 && !buyerCode; attempt += 1) {
        const candidate = createBuyerCode();
        const clash = await transaction.buyerAccount.findUnique({
          where: { buyerCode: candidate },
          select: { id: true },
        });
        if (!clash) buyerCode = candidate;
      }
      if (!buyerCode) {
        throw new ApiError(500, "A Buyer ID could not be generated. Please try again.");
      }
      const account = await transaction.buyerAccount.create({
        data: {
          invitationId: invitation.id,
          email: invitation.email,
          name: input.name,
          firstName,
          lastName,
          buyerCode,
          source: "OTHER",
          phone: null,
          country: null,
          passwordHash,
          // The one-time invitation link is shared privately by staff with this email.
          emailVerifiedAt: new Date(),
          activity: {
            create: {
              action: "INVITATION_ACCEPTED",
              entityType: "Enquiry",
              entityId: invitation.enquiryId,
              ipAddress,
            },
          },
        },
        select: { id: true },
      });

      if (invitation.enquiry.intent === "RESERVATION" && invitation.enquiry.unitId) {
        const residence = await transaction.residence.findUnique({
          where: { id: invitation.enquiry.unitId },
          select: { id: true, priceUsd: true },
        });
        if (residence?.priceUsd !== null && residence?.priceUsd !== undefined) {
          const reservation = await transaction.buyerReservation.create({
            data: {
              buyerId: account.id,
              residenceId: residence.id,
              sourceEnquiryId: invitation.enquiryId,
              priceUsd: residence.priceUsd,
              status: "PLEDGE_CREATED",
            },
            select: { id: true },
          });
          await transaction.buyerCaseStatusHistory.create({
            data: {
              reservationId: reservation.id,
              toStatus: "PLEDGE_CREATED",
              reason: "Application created from a MIRAI staff invitation",
            },
          });
          await transaction.buyerActivity.create({
            data: {
              buyerId: account.id,
              action: "RESIDENCE_REQUESTED",
              entityType: "BuyerReservation",
              entityId: reservation.id,
              details: { residenceId: residence.id, source: "qualified-enquiry" },
              ipAddress,
            },
          });
        }
      }

      return account;
    });

    return NextResponse.json({
      id: buyer.id,
      message: "Buyer access is ready. Sign in with your new password to enter the portal.",
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "An account already exists for this invitation email. Contact the MIRAI team for help." },
        { status: 409 }
      );
    }
    return jsonError(error);
  }
}
