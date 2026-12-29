import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import {
  getBuyerPortalOverview,
  updateBuyerCaseForBuyer,
} from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const buyer = await requireBuyerActor();
    const overview = await getBuyerPortalOverview(buyer.id);
    return NextResponse.json(overview, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-case-update:${buyer.id}`, 30, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many updates. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const body = await readJson(request);
    const result = await updateBuyerCaseForBuyer(buyer.id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning =
      result.submitted
        ? await notifyBuyerCaseUpdate({
            caseId: result.caseId,
            audience: "staff",
            message: "A buyer submitted a case update that is ready for staff review.",
          })
        : null;
    return NextResponse.json(
      { ...result, message: withNotificationWarning(result.message, warning) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}
