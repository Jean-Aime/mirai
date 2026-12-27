import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { saveAmenity } from "@/lib/services/content";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await ctx.params;
    const body = await readJson(req);
    const amenity = await saveAmenity(actor, id, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({ amenity });
  } catch (error) {
    return jsonError(error);
  }
}
