import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import {
  SAFE_BUYER_DOCUMENT_SELECT,
  uploadBuyerDocument,
} from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

export async function GET() {
  try {
    const buyer = await requireBuyerActor();
    const documents = await prisma.buyerDocument.findMany({
      where: { buyerId: buyer.id },
      select: SAFE_BUYER_DOCUMENT_SELECT,
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ documents }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-document-upload:${buyer.id}`, 20, 60 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many uploads. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiError(400, "Send the document as multipart form data.");
    }
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ApiError(422, "Choose a PDF, JPEG, or PNG file.");
    const rawRequestId = formData.get("requestId");
    const rawType = formData.get("type");
    const requestId =
      typeof rawRequestId === "string" && rawRequestId.trim() ? rawRequestId.trim() : null;
    const type = typeof rawType === "string" && rawType.trim() ? rawType.trim() : null;

    const bytes = Buffer.from(await file.arrayBuffer());
    const result = await uploadBuyerDocument({
      buyerId: buyer.id,
      requestId,
      type,
      bytes,
      filename: file.name,
      declaredMime: file.type,
      ip: clientIpFromHeaders(request.headers),
    });
    const warning = result.document.reservationId
      ? await notifyBuyerCaseUpdate({
          caseId: result.document.reservationId,
          audience: "staff",
          message: "A buyer uploaded a document to a case. Please review it in the staff portal.",
        })
      : null;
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
