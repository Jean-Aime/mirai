import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { respondToBuyerCase } from "@/lib/services/buyer-portal";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-respond:${buyer.id}`, 20, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many messages. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    const body = await readJson(request);
    const result = await respondToBuyerCase(buyer.id, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId: id,
      audience: "staff",
      message: "A buyer sent a response on a case. Please review it in the staff portal.",
    });
    return NextResponse.json(
      { ...result, message: withNotificationWarning(result.message, warning) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}
