import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { createLegalReviewReminder } from "@/lib/services/buyer-portal";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-legal-reminder:${actor.id}`, 20, 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many reminder emails. Please slow down." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }

    const { id } = await context.params;
    await createLegalReviewReminder(actor, id, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId: id,
      audience: "buyer",
      destination: "legal_documents",
      subject: "Action requested: review MIRAI legal documents",
      message:
        "Please review the published legal documents for your MIRAI application and confirm when you have read them.",
    });
    const message = warning
      ? withNotificationWarning("Reminder activity recorded for the buyer.", warning)
      : "Legal review reminder sent to the buyer.";
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
