import { NextResponse } from "next/server";
import { requireActor } from "@/lib/authz";
import { jsonError } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { listBuyerCasesForAdmin } from "@/lib/services/buyer-portal";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    assertPermission(actor, "manageBuyerReservations");
    const url = new URL(request.url);
    const result = await listBuyerCasesForAdmin(actor, {
      q: url.searchParams.get("q") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      queue: url.searchParams.get("queue") ?? undefined,
      assignedToId: url.searchParams.get("assignedToId") ?? undefined,
      page: Number(url.searchParams.get("page") ?? "1"),
      pageSize: Number(url.searchParams.get("pageSize") ?? "10"),
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
