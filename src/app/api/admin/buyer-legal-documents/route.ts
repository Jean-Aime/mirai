import { NextResponse } from "next/server";
import { clientIpFromHeaders, requireActor } from "@/lib/authz";
import { assertTrustedOrigin } from "@/lib/csrf";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import {
  listLegalDocumentsForAdmin,
  uploadLegalDocument,
} from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_LEGAL_BYTES = 25 * 1024 * 1024;

export async function GET() {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const documents = await listLegalDocumentsForAdmin(actor);
    return NextResponse.json(
      { documents },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiError(400, "Send the legal document as multipart form data.");
    }
    const file = formData.get("file");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw new ApiError(422, "Select a PDF file to upload.");
    }
    if (file.size > MAX_LEGAL_BYTES + 1024 * 1024) {
      throw new ApiError(413, "Legal document is too large. Maximum size is 25 MB.");
    }
    const title = formData.get("title");
    const description = formData.get("description");
    const category = formData.get("category");
    const effectiveAt = formData.get("effectiveAt");
    const replaceDocumentId = formData.get("replaceDocumentId");
    const sortOrderRaw = formData.get("sortOrder");
    const isActiveRaw = formData.get("isActive");
    const sortOrder =
      typeof sortOrderRaw === "string" && sortOrderRaw.trim() !== ""
        ? Number(sortOrderRaw)
        : 0;
    const meta = {
      title: typeof title === "string" ? title : "",
      description: typeof description === "string" ? description : undefined,
      category:
        typeof category === "string" && category.trim() !== "" ? category : undefined,
      effectiveAt:
        typeof effectiveAt === "string" && effectiveAt.trim() !== "" ? effectiveAt : undefined,
      replaceDocumentId:
        typeof replaceDocumentId === "string" && replaceDocumentId.trim() !== ""
          ? replaceDocumentId
          : undefined,
      sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
      isActive: isActiveRaw === "false" ? false : true,
    };
    const bytes = Buffer.from(await file.arrayBuffer());
    const document = await uploadLegalDocument(
      actor,
      { bytes, filename: file.name || "legal-document.pdf", declaredMime: file.type || null },
      meta,
      { ip: clientIpFromHeaders(request.headers) }
    );
    return NextResponse.json(
      { document, message: "Legal document uploaded." },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return jsonError(error);
  }
}
