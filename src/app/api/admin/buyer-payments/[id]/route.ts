import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { reviewBuyerPayment } from "@/lib/services/buyer-portal";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-payment-review:${actor.id}`, 60, 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many actions. Please slow down." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    const body = await readJson(request);
    const result = await reviewBuyerPayment(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId: result.reservationId,
      audience: "buyer",
      message: "The MIRAI team reviewed your reported payment evidence. Sign in to view the result and any next steps.",
    });
    return NextResponse.json(
      { ...result, message: withNotificationWarning(result.message, warning) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}
