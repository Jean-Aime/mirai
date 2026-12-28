import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireActor } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/rbac";
import { decryptBuyerDocument } from "@/lib/buyer-security";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const { id } = await context.params;
    const document = await prisma.buyerDocument.findUnique({
      where: { id },
      select: { privateKey: true, originalName: true },
    });
    if (!document?.privateKey) throw new ApiError(404, "Buyer document not found.");
    const encrypted = await readFile(path.join(process.cwd(), ".private", "buyer-documents", `${document.privateKey}.enc`));
    const content = decryptBuyerDocument(encrypted);
    const filename = (document.originalName ?? "buyer-document").replace(/[^\w.-]/g, "_").slice(0, 120);
    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${filename || "buyer-document"}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
