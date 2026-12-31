import { NextResponse } from "next/server";
import { requireBuyerActor, clientIpFromHeaders } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { updateBuyerProfile } from "@/lib/services/buyer-portal";

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-profile-update:${buyer.id}`, 30, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many updates. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const result = await updateBuyerProfile(buyer.id, await readJson(request), {
      ip: clientIpFromHeaders(request.headers),
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
