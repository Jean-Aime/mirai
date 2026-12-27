import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { updateUser } from "@/lib/services/users";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await ctx.params;
    const body = await readJson(req);
    const user = await updateUser(actor, id, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({ user });
  } catch (error) {
    return jsonError(error);
  }
}
