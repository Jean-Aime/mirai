import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { getProgramReadiness, getProgramSettings, saveProgramSettings } from "@/lib/buyer-program";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const settings = await getProgramSettings();
    const readiness = getProgramReadiness(settings);
    return NextResponse.json({ settings, readiness }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const limited = await rateLimit(`admin-buyer-program:${actor.id}`, 30, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many updates. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const body = await readJson(request);
    const settings = await saveProgramSettings(actor, body, {
      ip: clientIpFromHeaders(request.headers),
    });
    const readiness = getProgramReadiness(settings);
    return NextResponse.json({
      settings,
      readiness,
      message: "Program settings saved.",
    });
  } catch (error) {
    return jsonError(error);
  }
}
