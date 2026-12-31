import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { deleteBuyerAccountAndData } from "@/lib/services/buyer-portal";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-buyer-delete:${actor.id}`, 10, 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many deletion attempts. Please slow down." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }

    const { id } = await context.params;
    const deleted = await deleteBuyerAccountAndData(actor, id, {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({
      message: `Buyer ${deleted.email} and their portal data were permanently deleted. The original enquiry and staff audit trail were retained.`,
    });
  } catch (error) {
    return jsonError(error);
  }
}
