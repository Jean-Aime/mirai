import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { submitPaymentEvidence } from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    caseId: z.string().trim().min(1).max(40),
  })
  .passthrough();

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-payment-evidence:${buyer.id}`, 5, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many payment evidence submissions. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const body = await readJson(request);
    const { caseId } = bodySchema.parse(body);
    const { caseId: _ignored, ...evidence } = body as Record<string, unknown>;
    void _ignored;
    const result = await submitPaymentEvidence(buyer.id, caseId, evidence, {
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = await notifyBuyerCaseUpdate({
      caseId,
      audience: "staff",
      message: "A buyer submitted payment evidence that needs staff review.",
    });
    return NextResponse.json(
      { ...result, message: withNotificationWarning(result.message, warning) },
      {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
      }
    );
  } catch (error) {
    return jsonError(error);
  }
}
