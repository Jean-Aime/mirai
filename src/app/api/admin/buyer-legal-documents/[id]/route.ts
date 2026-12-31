import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { deleteLegalDocument, updateLegalDocument } from "@/lib/services/buyer-portal";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const document = await updateLegalDocument(actor, id, await readJson(request), {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({ document, message: "Legal document updated." });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    await deleteLegalDocument(actor, id, { ip: clientIpFromHeaders(request.headers) });
    return NextResponse.json({ message: "Legal document deleted." });
  } catch (error) {
    return jsonError(error);
  }
}
