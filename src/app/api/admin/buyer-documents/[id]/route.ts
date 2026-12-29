import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { reviewBuyerDocument } from "@/lib/services/buyer-portal";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const body = await readJson(request);
    const document = await reviewBuyerDocument(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = document.reservationId
      ? await notifyBuyerCaseUpdate({
          caseId: document.reservationId,
          audience: "buyer",
          message: "The MIRAI team reviewed a document on your case. Sign in to see the review result and any next steps.",
        })
      : null;
    return NextResponse.json({
      document,
      message: withNotificationWarning("Document review saved.", warning),
    });
  } catch (error) {
    return jsonError(error);
  }
}
