import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { saveMediaConfig } from "@/lib/services/media";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const settings = await saveMediaConfig(actor, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({
      filmUrl: settings.filmUrl,
      default3DLighting: settings.default3DLighting,
      hotspots: settings.hotspots,
    });
  } catch (error) {
    return jsonError(error);
  }
}
