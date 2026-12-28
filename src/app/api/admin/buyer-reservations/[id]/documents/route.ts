import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { encryptBuyerDocument } from "@/lib/buyer-security";

export const runtime = "nodejs";
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  let filePath: string | null = null;
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    if (process.env.NODE_ENV !== "development") {
      throw new ApiError(503, "Agreement uploads are available only in the local development environment.");
    }

    const { id } = await context.params;
    const reservation = await prisma.buyerReservation.findUnique({
      where: { id },
      select: { id: true, buyerId: true, status: true },
    });
    if (!reservation) throw new ApiError(404, "Buyer request not found.");
    if (reservation.status !== "UNDER_REVIEW") {
      throw new ApiError(409, "A prepared agreement can be shared only while the request is under review.");
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > MAX_FILE_BYTES) {
      throw new ApiError(422, "Choose an agreement file smaller than 10 MB.");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new ApiError(422, "Only PDF agreement files are accepted.");
    }

    const privateKey = randomUUID();
    const directory = path.join(process.cwd(), ".private", "buyer-documents");
    filePath = path.join(directory, `${privateKey}.enc`);
    await mkdir(directory, { recursive: true });
    await writeFile(filePath, encryptBuyerDocument(bytes), { flag: "wx" });

    try {
      const document = await prisma.$transaction(async (transaction) => {
        const created = await transaction.buyerDocument.create({
          data: {
            buyerId: reservation.buyerId,
            reservationId: id,
            type: "AGREEMENT",
            title: "Subscription agreement",
            status: "AVAILABLE",
            originalName: path.basename(file.name).replace(/[^\w.-]/g, "_").slice(0, 120) || "subscription-agreement.pdf",
            privateKey,
            mimeType: "application/pdf",
            sizeBytes: bytes.length,
          },
          select: { id: true, title: true },
        });
        await transaction.buyerActivity.create({
          data: {
            buyerId: reservation.buyerId,
            action: "AGREEMENT_DOCUMENT_SHARED",
            entityType: "BuyerDocument",
            entityId: created.id,
            ipAddress: clientIpFromHeaders(request.headers),
          },
        });
        await logAudit(transaction, {
          actor,
          entityType: "BuyerDocument",
          entityId: created.id,
          action: "CREATE",
          after: { reservationId: id, type: "AGREEMENT" },
          ipAddress: clientIpFromHeaders(request.headers),
        });
        return created;
      });
      return NextResponse.json({ document }, { status: 201 });
    } catch (error) {
      await unlink(filePath);
      throw error;
    }
  } catch (error) {
    return jsonError(error);
  }
}
