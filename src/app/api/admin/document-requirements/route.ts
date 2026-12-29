import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import {
  createDocumentRequirement,
  listDocumentRequirements,
} from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const requirements = await listDocumentRequirements(true);
    return NextResponse.json(
      { requirements },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageDocumentRequirements");
    const body = await readJson(request);
    const requirement = await createDocumentRequirement(actor, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({ requirement, message: "Document requirement created." }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
