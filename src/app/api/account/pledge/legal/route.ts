import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { getBuyerPortalOverview, acceptLegalDocuments } from "@/lib/services/buyer-portal";

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-legal:${buyer.id}`, 20, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const body = (await request.json().catch(() => ({}))) as { documentIds?: unknown };
    const documentIds = Array.isArray(body?.documentIds)
      ? body.documentIds.filter((value): value is string => typeof value === "string")
      : undefined;
    const result = await acceptLegalDocuments(buyer.id, {
      ip: clientIpFromHeaders(request.headers),
      documentIds,
    });
    const overview = await getBuyerPortalOverview(buyer.id);
    const warning = !result.changed
      ? null
      : overview.currentCase
      ? await notifyBuyerCaseUpdate({
          caseId: overview.currentCase.id,
          audience: "buyer",
          message:
            "Legal documents confirmed. Next step: upload a KYC identity document, or skip KYC and sign your reservation agreement.",
        })
      : null;
    return NextResponse.json({
      ...result,
      message: withNotificationWarning(result.message, warning),
    });
  } catch (error) {
    return jsonError(error);
  }
}
