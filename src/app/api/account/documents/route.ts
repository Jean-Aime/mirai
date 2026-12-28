import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireBuyerActor, clientIpFromHeaders } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { encryptBuyerDocument } from "@/lib/buyer-security";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const documentTypeSchema = z.enum(["IDENTITY", "PROOF_OF_ADDRESS", "OTHER"]);

function isAllowedFile(bytes: Buffer): boolean {
  const pdf = bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return pdf || jpeg || png;
}

export async function GET() {
  try {
    const buyer = await requireBuyerActor();
    const documents = await prisma.buyerDocument.findMany({
      where: { buyerId: buyer.id },
      select: {
        id: true,
        type: true,
        title: true,
        status: true,
        originalName: true,
        sizeBytes: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ documents }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  let filePath: string | null = null;
  try {
    const buyer = await requireBuyerActor();
    if (process.env.NODE_ENV !== "development") {
      throw new ApiError(503, "Document uploads are available only in the local development environment.");
    }

    const formData = await request.formData();
    const type = documentTypeSchema.parse(formData.get("type"));
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ApiError(422, "Choose a PDF, JPEG, or PNG file.");
    if (file.size < 1 || file.size > MAX_FILE_BYTES) {
      throw new ApiError(413, "The file must be smaller than 10 MB.");
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!isAllowedFile(bytes)) throw new ApiError(422, "Only valid PDF, JPEG, or PNG documents are accepted.");

    const privateKey = randomUUID();
    const directory = path.join(process.cwd(), ".private", "buyer-documents");
    filePath = path.join(directory, `${privateKey}.enc`);
    await mkdir(directory, { recursive: true });
    await writeFile(filePath, encryptBuyerDocument(bytes), { flag: "wx" });

    try {
      const document = await prisma.$transaction(async (transaction) => {
        const created = await transaction.buyerDocument.create({
          data: {
            buyerId: buyer.id,
            type,
            title: type === "IDENTITY" ? "Identity document" : type === "PROOF_OF_ADDRESS" ? "Proof of address" : "Buyer document",
            status: "PENDING_REVIEW",
            originalName: path.basename(file.name).replace(/[^\w.-]/g, "_").slice(0, 120) || "buyer-document",
            privateKey,
            mimeType: file.type || "application/octet-stream",
            sizeBytes: bytes.length,
          },
          select: { id: true },
        });
        await transaction.buyerActivity.create({
          data: {
            buyerId: buyer.id,
            action: "DOCUMENT_UPLOADED",
            entityType: "BuyerDocument",
            entityId: created.id,
            details: { type, sizeBytes: bytes.length },
            ipAddress: clientIpFromHeaders(request.headers),
          },
        });
        return created;
      });
      return NextResponse.json({ id: document.id, message: "Your document was uploaded securely for local development." }, { status: 201 });
    } catch (error) {
      await unlink(filePath);
      throw error;
    }
  } catch (error) {
    return jsonError(error);
  }
}
