import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { deletePoi, updatePoi } from "@/lib/services/content";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await ctx.params;
    const body = await readJson(req);
    const poi = await updatePoi(actor, id, body, { ip: clientIpFromHeaders(req.headers) });
    return NextResponse.json({ poi });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await ctx.params;
    const result = await deletePoi(actor, id, { ip: clientIpFromHeaders(req.headers) });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
