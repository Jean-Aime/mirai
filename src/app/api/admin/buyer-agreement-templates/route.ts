import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import {
  createAgreementTemplateDraft,
  listAgreementTemplatesForAdmin,
} from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const templates = await listAgreementTemplatesForAdmin(actor);
    return NextResponse.json({ templates }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-agreement-template:${actor.id}`, 30, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many updates. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const template = await createAgreementTemplateDraft(actor, await readJson(request), {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json(
      { template, message: `Agreement template draft version ${template.version} saved.` },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}
