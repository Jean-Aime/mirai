import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { saveBuyingContent } from "@/lib/services/content";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const settings = await saveBuyingContent(actor, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({
      handoverLabel: settings.handoverLabel,
      buyingSteps: settings.buyingSteps,
      reservingCopy: settings.reservingCopy,
      buyingAbroadCopy: settings.buyingAbroadCopy,
    });
  } catch (error) {
    return jsonError(error);
  }
}
