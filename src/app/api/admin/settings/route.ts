import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { saveSettings } from "@/lib/services/settings";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const settings = await saveSettings(actor, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({ settings });
  } catch (error) {
    return jsonError(error);
  }
}
