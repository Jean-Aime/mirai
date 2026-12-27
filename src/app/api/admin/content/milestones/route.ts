import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { saveMilestones } from "@/lib/services/content";

export const dynamic = "force-dynamic";

// Replace the full payment plan. Rejects any set that does not total 100%.
export async function PUT(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const milestones = await saveMilestones(actor, body, {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json({ milestones });
  } catch (error) {
    return jsonError(error);
  }
}
