import { NextResponse } from "next/server";
import { requireBuyerActor } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getOwnedDocumentVerification } from "@/lib/services/buyer-portal";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-doc-verify:${buyer.id}`, 90, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many verification requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const { id } = await context.params;
    const result = await getOwnedDocumentVerification(buyer.id, id);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
