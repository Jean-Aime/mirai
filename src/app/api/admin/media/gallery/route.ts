import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { addGalleryItemFromBuffer } from "@/lib/services/media";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Upload a gallery image (multipart/form-data: file, title, category).
export async function POST(req: Request) {
  try {
    const actor = await requireActor();
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      throw new ApiError(422, "Choose an image file to upload.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const item = await addGalleryItemFromBuffer(
      actor,
      {
        buffer,
        filename: file.name,
        title: String(form.get("title") ?? ""),
        category: String(form.get("category") ?? ""),
        isPublished: form.get("isPublished") !== "false",
      },
      { ip: clientIpFromHeaders(req.headers) }
    );

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
