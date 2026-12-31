import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { skipKyc } from "@/lib/services/buyer-portal";

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-skip-kyc:${buyer.id}`, 10, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const result = await skipKyc(buyer.id, { ip: clientIpFromHeaders(request.headers) });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
