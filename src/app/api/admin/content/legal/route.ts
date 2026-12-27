import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { saveLegal } from "@/lib/services/content";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const settings = await saveLegal(actor, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({
      privacyMd: settings.privacyMd,
      termsMd: settings.termsMd,
      developerName: settings.developerName,
      contractorName: settings.contractorName,
    });
  } catch (error) {
    return jsonError(error);
  }
}
