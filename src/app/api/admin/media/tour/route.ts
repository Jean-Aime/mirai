import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { saveTourSlides } from "@/lib/services/media";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const slides = await saveTourSlides(actor, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({ slides });
  } catch (error) {
    return jsonError(error);
  }
}
