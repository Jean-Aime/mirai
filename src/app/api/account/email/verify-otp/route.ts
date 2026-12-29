import { NextResponse } from "next/server";
import { assertTrustedOrigin } from "@/lib/csrf";
import { clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { buyerEmailSchema } from "@/lib/buyer-validators";
import { verifyBuyerEmailOtp } from "@/lib/services/buyer-account";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const ip = clientIpFromHeaders(request.headers);
    const body = await readJson(request);
    const emailInput =
      typeof body === "object" && body !== null && "email" in body ? body.email : undefined;
    const { email } = buyerEmailSchema.parse({ email: emailInput });
    const ipLimit = await rateLimit(`buyer-verify-otp-ip:${ip}`, 20, 10 * 60 * 1000);
    const emailLimit = await rateLimit(`buyer-verify-otp-email:${email}`, 10, 10 * 60 * 1000);
    if (!ipLimit.success || !emailLimit.success) {
      const retryAfterSeconds = Math.max(
        ipLimit.success ? 0 : ipLimit.retryAfterSeconds,
        emailLimit.success ? 0 : emailLimit.retryAfterSeconds
      );
      return NextResponse.json(
        { error: "Too many verification attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }
    const result = await verifyBuyerEmailOtp(body, { ip });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
