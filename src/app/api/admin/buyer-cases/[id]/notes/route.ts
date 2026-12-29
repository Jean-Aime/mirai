import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { addCaseNote } from "@/lib/services/buyer-portal";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const body = await readJson(request);
    const note = await addCaseNote(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning =
      note.visibility === "BUYER"
        ? await notifyBuyerCaseUpdate({
            caseId: id,
            audience: "buyer",
            message: "The MIRAI team sent you a message about your case. Sign in to read it securely.",
          })
        : null;
    return NextResponse.json(
      {
        note,
        message: withNotificationWarning(
          note.visibility === "INTERNAL" ? "Internal note saved." : "Message sent to the buyer.",
          warning
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    return jsonError(error);
  }
}
