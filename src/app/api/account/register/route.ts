import { NextResponse } from "next/server";
import { assertTrustedOrigin } from "@/lib/csrf";
import { appBaseUrl } from "@/lib/email";
import { clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { registerBuyer } from "@/lib/services/buyer-account";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const ip = clientIpFromHeaders(request.headers);
    const limited = await rateLimit(`buyer-register:${ip}`, 5, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const body = await readJson(request);
    const result = await registerBuyer(body, { ip, baseUrl: appBaseUrl(request) });
    return NextResponse.json(result, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
