import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { signReservationAgreement } from "@/lib/services/buyer-portal";

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-agreement-sign:${buyer.id}`, 15, 30 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const body = await readJson(request);
    const result = await signReservationAgreement(buyer.id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const caseId = result.document.reservationId;
    let warning: string | null = null;
    if (caseId) {
      const buyerWarning = await notifyBuyerCaseUpdate({
        caseId,
        audience: "buyer",
        message:
          "Your reservation agreement was signed and sent to MIRAI staff for review. We will email you when the review is complete.",
      });
      const staffWarning = await notifyBuyerCaseUpdate({
        caseId,
        audience: "staff",
        message: "A buyer signed the reservation agreement and is awaiting review.",
      });
      warning = [buyerWarning, staffWarning].filter(Boolean).join(" ") || null;
    }
    return NextResponse.json(
      {
        ...result,
        message: withNotificationWarning(
          "Your reservation agreement was signed on screen and sent to MIRAI staff for review. Status: Awaiting review.",
          warning
        ),
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}
