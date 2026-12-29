import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { createDocumentRequest } from "@/lib/services/buyer-portal";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const body = await readJson(request);
    const documentRequest = await createDocumentRequest(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId: id,
      audience: "buyer",
      message: "The MIRAI team requested a document for your case. Sign in to view the request and upload it securely.",
    });
    return NextResponse.json(
      {
        documentRequest,
        message: withNotificationWarning("Document request added. The buyer can see it now.", warning),
      },
      { status: 201 }
    );
  } catch (error) {
    return jsonError(error);
  }
}
