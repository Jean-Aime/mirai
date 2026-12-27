import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { inviteUser } from "@/lib/services/users";

export const dynamic = "force-dynamic";

// Invite a team member. The temporary password is returned once.
export async function POST(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const result = await inviteUser(actor, body, { ip: clientIpFromHeaders(req.headers) });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
