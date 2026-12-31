import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { caseStatusLabel } from "@/lib/buyer-workflow";
import { staffTransitionBuyerCase } from "@/lib/services/buyer-portal";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-case-transition:${actor.id}`, 120, 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many actions. Please slow down." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    const body = await readJson(request);
    const result = await staffTransitionBuyerCase(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId: id,
      audience: "buyer",
      message: `The MIRAI team updated your application to: ${caseStatusLabel(result.status)}. Sign in to review the latest status and next step.`,
    });
    return NextResponse.json({
      ...result,
      message: withNotificationWarning(
        `Application status updated to ${caseStatusLabel(result.status)}.`,
        warning
      ),
    });
  } catch (error) {
    return jsonError(error);
  }
}
