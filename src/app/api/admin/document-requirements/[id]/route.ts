import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import {
  deleteDocumentRequirement,
  updateDocumentRequirement,
} from "@/lib/services/buyer-portal";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageDocumentRequirements");
    const { id } = await context.params;
    const body = await readJson(request);
    const requirement = await updateDocumentRequirement(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({ requirement, message: "Document requirement updated." });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageDocumentRequirements");
    const { id } = await context.params;
    const result = await deleteDocumentRequirement(actor, id, {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({ ...result, message: "Document requirement deleted." });
  } catch (error) {
    return jsonError(error);
  }
}
