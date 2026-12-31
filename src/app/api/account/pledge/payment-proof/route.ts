import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireBuyerActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";
import { uploadPaymentProof } from "@/lib/services/buyer-portal";

export const runtime = "nodejs";

const MAX_PROOF_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const buyer = await requireBuyerActor();
    const limited = await rateLimit(`buyer-payment-proof:${buyer.id}`, 10, 60 * 60 * 1000);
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
      throw new ApiError(400, "Send the payment proof as multipart form data.");
    }
    const file = formData.get("file");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError(422, "Select your bank payment confirmation or wire receipt to upload.");
    }
    if (file.size > MAX_PROOF_BYTES + 1024 * 1024) {
      throw new ApiError(413, "Payment proof is too large. Maximum size is 10 MB.");
    }
    const amountRaw = formData.get("amountUsd");
    const paymentDate = formData.get("paymentDate");
    const transactionReference = formData.get("transactionReference");
    if (typeof amountRaw !== "string" || !amountRaw.trim()) {
      throw new ApiError(422, "Enter the amount you paid in US dollars.");
    }
    if (typeof paymentDate !== "string" || !paymentDate.trim()) {
      throw new ApiError(422, "Enter the date of the wire payment.");
    }
    if (typeof transactionReference !== "string" || !transactionReference.trim()) {
      throw new ApiError(422, "Enter the bank transaction reference.");
    }
    const amountUsd = Number(amountRaw);
    if (!Number.isFinite(amountUsd)) {
      throw new ApiError(422, "Enter the amount you paid in US dollars.");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const result = await uploadPaymentProof({
      buyerId: buyer.id,
      bytes,
      filename: file.name || "payment-proof",
      declaredMime: file.type || null,
      amountUsd,
      paymentDate,
      transactionReference,
      ip: clientIpFromHeaders(request.headers),
    });
    const caseId = result.document.reservationId;
    const warning = caseId
      ? await notifyBuyerCaseUpdate({
          caseId,
          audience: "staff",
          message: "A buyer uploaded payment proof for the committed amount. Re-check it and confirm completion.",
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
