import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import {
  getBuyerCaseForAdmin,
  updateBuyerCaseSettings,
} from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const buyerCase = await getBuyerCaseForAdmin(actor, id);
    return NextResponse.json({ case: buyerCase }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const body = await readJson(request);
    const updated = await updateBuyerCaseSettings(actor, id, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({ case: updated, message: "Application settings updated." });
  } catch (error) {
    return jsonError(error);
  }
}
