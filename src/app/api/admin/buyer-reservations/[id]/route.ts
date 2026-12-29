import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { staffTransitionBuyerCase } from "@/lib/services/buyer-portal";

// Legacy endpoint kept for existing admin clients. Uses the same state machine
// as /api/admin/buyer-cases/[id]/transition.
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const body = await readJson(request);
    const updated = await staffTransitionBuyerCase(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({ reservation: updated });
  } catch (error) {
    return jsonError(error);
  }
}
