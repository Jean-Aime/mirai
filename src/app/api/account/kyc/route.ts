import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { uploadKycDocument } from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

const MAX_KYC_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-kyc-upload:${buyer.id}`, 20, 60 * 60 * 1000);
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
      throw new ApiError(400, "Send the KYC document as multipart form data.");
    }
    const file = formData.get("file");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError(422, "Select a KYC identity document to upload.");
    }
    if (file.size > MAX_KYC_BYTES + 1024 * 1024) {
      throw new ApiError(413, "KYC document is too large. Maximum size is 10 MB.");
    }
    const documentType = formData.get("documentType");
    if (typeof documentType !== "string" || !documentType.trim()) {
      throw new ApiError(422, "Select the document type (for example Passport).");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const result = await uploadKycDocument({
      buyerId: buyer.id,
      documentType,
      bytes,
      filename: file.name || "kyc-document",
      declaredMime: file.type || null,
      ip: clientIpFromHeaders(request.headers),
    });
    const caseId = result.document.reservationId;
    const warning = caseId
      ? await notifyBuyerCaseUpdate({
          caseId,
          audience: "staff",
          message: "A buyer uploaded a KYC identity document. Review it in the buyer applications queue.",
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
