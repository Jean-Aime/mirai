import { NextResponse } from "next/server";
import { assertPermission } from "@/lib/rbac";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { createBuyerInvitationToken, hashBuyerInvitationToken } from "@/lib/buyer-security";

export const dynamic = "force-dynamic";

const INVITATION_HOURS = 48;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (process.env.NODE_ENV !== "development") {
      throw new ApiError(503, "Buyer invitations are available only in the local development environment.");
    }

    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const token = createBuyerInvitationToken();
    const tokenHash = hashBuyerInvitationToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITATION_HOURS * 60 * 60 * 1000);

    const invitation = await prisma.$transaction(async (transaction) => {
      const enquiry = await transaction.enquiry.findUnique({
        where: { id },
        select: { id: true, email: true, fullName: true, crmStatus: true },
      });
      if (!enquiry) throw new ApiError(404, "Enquiry not found.");
      if (enquiry.crmStatus !== "RESERVATION_DISCUSSED") {
        throw new ApiError(409, "Contact and qualify this lead, then save the CRM stage as Reservation discussed before inviting them.");
      }

      const email = enquiry.email.trim().toLowerCase();
      if (await transaction.buyerAccount.findUnique({ where: { email }, select: { id: true } })) {
        throw new ApiError(409, "A buyer account already exists for this email. Contact the buyer through their existing account instead.");
      }

      const existing = await transaction.buyerInvitation.findUnique({
        where: { enquiryId: enquiry.id },
        select: { id: true, acceptedAt: true, expiresAt: true, revokedAt: true },
      });
      if (existing?.acceptedAt) {
        throw new ApiError(409, "This invitation has already been accepted.");
      }

      const saved = await transaction.buyerInvitation.upsert({
        where: { enquiryId: enquiry.id },
        create: {
          enquiryId: enquiry.id,
          createdById: actor.id,
          email,
          name: enquiry.fullName,
          tokenHash,
          expiresAt,
        },
        update: {
          createdById: actor.id,
          email,
          name: enquiry.fullName,
          tokenHash,
          expiresAt,
          revokedAt: null,
        },
        select: { id: true, enquiryId: true, email: true, expiresAt: true },
      });

      await logAudit(transaction, {
        actor,
        entityType: "BuyerInvitation",
        entityId: saved.id,
        action: "INVITE",
        before: existing
          ? { status: existing.revokedAt ? "REVOKED" : existing.expiresAt <= now ? "EXPIRED" : "PENDING" }
          : undefined,
        after: { enquiryId: saved.enquiryId, email: saved.email, expiresAt: saved.expiresAt },
        ipAddress: clientIpFromHeaders(request.headers),
      });

      return saved;
    });

    return NextResponse.json({
      token,
      expiresAt: invitation.expiresAt,
      message: "Copy this one-time invitation link now. The raw token will not be shown again.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
