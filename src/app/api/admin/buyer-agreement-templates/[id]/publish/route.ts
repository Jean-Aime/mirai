import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { publishAgreementTemplate } from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-agreement-template-publish:${actor.id}`, 30, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many updates. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    const template = await publishAgreementTemplate(actor, id, {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json({
      template,
      message: `Agreement template version ${template.version} is published. New signatures use this version; earlier signed agreements are unchanged.`,
    });
  } catch (error) {
    return jsonError(error);
  }
}
