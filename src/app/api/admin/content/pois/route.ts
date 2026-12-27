import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { createPoi } from "@/lib/services/content";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const poi = await createPoi(actor, body, { ip: clientIpFromHeaders(req.headers) });
    return NextResponse.json({ poi }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
