import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { cancelDocumentRequest } from "@/lib/services/buyer-portal";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; requestId: string }> }
) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id, requestId } = await context.params;
    const updated = await cancelDocumentRequest(actor, id, requestId, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId: id,
      audience: "buyer",
      message: "The MIRAI team updated a document request on your case. Sign in to review the current request list.",
    });
    return NextResponse.json({
      documentRequest: updated,
      message: withNotificationWarning("Document request cancelled.", warning),
    });
  } catch (error) {
    return jsonError(error);
  }
}
