import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { deleteFaq } from "@/lib/services/content";

export const dynamic = "force-dynamic";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await ctx.params;
    const result = await deleteFaq(actor, id, { ip: clientIpFromHeaders(req.headers) });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
