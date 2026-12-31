import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { getBuyerPortalOverview, resubmitForReview } from "@/lib/services/buyer-portal";

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-resubmit:${buyer.id}`, 10, 30 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const result = await resubmitForReview(buyer.id, {
      ip: clientIpFromHeaders(request.headers),
    });
    const overview = await getBuyerPortalOverview(buyer.id);
    const warning = overview.currentCase
      ? await notifyBuyerCaseUpdate({
          caseId: overview.currentCase.id,
          audience: "staff",
          message: "A buyer resubmitted an application for review.",
        })
      : null;
    return NextResponse.json({
      ...result,
      message: withNotificationWarning(result.message, warning),
    });
  } catch (error) {
    return jsonError(error);
  }
}
