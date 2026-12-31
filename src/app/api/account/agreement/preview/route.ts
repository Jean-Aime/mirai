import { NextResponse } from "next/server";
import { requireBuyerActor } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getAgreementPreviewForBuyer } from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

export async function GET() {
  try {
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-agreement-preview:${buyer.id}`, 60, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many downloads. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    const preview = await getAgreementPreviewForBuyer(buyer.id);
    const safeName = preview.fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
    return new NextResponse(new Uint8Array(preview.content), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(preview.content.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
