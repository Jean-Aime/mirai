import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { reviewPaymentProof } from "@/lib/services/buyer-portal";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-payment-proof:${actor.id}`, 60, 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many actions. Please slow down." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    const body = (await readJson(request)) as { action?: unknown };
    const result = await reviewPaymentProof(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId: id,
      audience: "buyer",
      message:
        result.status === "COMPLETE"
          ? "Your payment was confirmed and your commitment is Complete. Sign in to download your final password-protected documents."
          : "MIRAI staff need a new or clearer payment proof. Sign in to read the note and upload a new proof.",
    });
    return NextResponse.json({
      ...result,
      message: withNotificationWarning(result.message, warning),
    });
  } catch (error) {
    return jsonError(error);
  }
}
