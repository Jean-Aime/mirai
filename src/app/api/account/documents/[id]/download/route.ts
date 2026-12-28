import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireBuyerActor } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { decryptBuyerDocument } from "@/lib/buyer-security";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const buyer = await requireBuyerActor();
    const { id } = await context.params;
    const document = await prisma.buyerDocument.findFirst({
      where: { id, buyerId: buyer.id },
      select: { privateKey: true, originalName: true },
    });
    if (!document?.privateKey) throw new ApiError(404, "Document not found.");

    const stored = await readFile(path.join(process.cwd(), ".private", "buyer-documents", `${document.privateKey}.enc`));
    const content = decryptBuyerDocument(stored);
    const safeName = (document.originalName ?? "buyer-document").replace(/[^\w.-]/g, "_").slice(0, 120);
    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName || "buyer-document"}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
