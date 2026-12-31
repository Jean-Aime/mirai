import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import {
  generateCommitmentLetter,
  getBuyerPortalOverview,
  getLatestCommitmentLetterForBuyer,
} from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-commitment-letter-download:${buyer.id}`, 60, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many downloads. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const letter = await getLatestCommitmentLetterForBuyer(buyer.id);
    const safeName = letter.fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
    return new NextResponse(new Uint8Array(letter.content), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(letter.content.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-commitment-letter:${buyer.id}`, 8, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many letter requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const result = await generateCommitmentLetter(buyer.id, await readJson(request), {
      ip: clientIpFromHeaders(request.headers),
    });
    const overview = await getBuyerPortalOverview(buyer.id);
    const warning = overview.currentCase
      ? await notifyBuyerCaseUpdate({
          caseId: overview.currentCase.id,
          audience: "buyer",
          message:
            "Your Investment Commitment Confirmation letter is ready on the Documents page. Check the amount and designated account in your own letter before sending the wire.",
        })
      : null;
    return NextResponse.json(
      { ...result, message: withNotificationWarning(result.message, warning) },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}
