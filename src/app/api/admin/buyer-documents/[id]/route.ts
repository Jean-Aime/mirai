import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { reviewKycDocument } from "@/lib/services/buyer-portal";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const body = await readJson(request);
    const document = await reviewKycDocument(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = document.reservationId
      ? await notifyBuyerCaseUpdate({
          caseId: document.reservationId,
          audience: "buyer",
          message:
            document.status === "APPROVED"
              ? "MIRAI staff approved a KYC document on your application. Sign in to see the review result."
              : document.status === "REJECTED"
                ? "MIRAI staff rejected a KYC document on your application. Sign in to read the reason and upload a new document."
                : "MIRAI staff asked for changes to a KYC document. Sign in to read the note and upload a replacement.",
        })
      : null;
    return NextResponse.json({
      document,
      message: withNotificationWarning("KYC review saved.", warning),
    });
  } catch (error) {
    return jsonError(error);
  }
}
