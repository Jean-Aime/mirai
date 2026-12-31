import { NextResponse } from "next/server";
import { assertTrustedOrigin } from "@/lib/csrf";
import { appBaseUrl } from "@/lib/email";
import { clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { resendBuyerVerification } from "@/lib/services/buyer-account";
import { buyerEmailSchema } from "@/lib/buyer-validators";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const ip = clientIpFromHeaders(request.headers);
    const ipLimit = await rateLimit(`buyer-resend-ip:${ip}`, 10, 15 * 60 * 1000);
    if (!ipLimit.success) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      );
    }
    const body = await readJson(request);
    const { email } = buyerEmailSchema.parse(body);
    const emailLimit = await rateLimit(`buyer-resend-email:${email}`, 3, 15 * 60 * 1000);
    if (!emailLimit.success) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } }
      );
    }
    const result = await resendBuyerVerification(
      { email },
      { ip, baseUrl: appBaseUrl(request) }
    );
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
