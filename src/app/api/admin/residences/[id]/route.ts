import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { computeKpis } from "@/lib/kpis";
import { prisma } from "@/lib/prisma";
import { deleteResidence, updateResidence } from "@/lib/services/residences";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const actor = await requireActor();
    const { id } = await ctx.params;
    const body = await readJson(req);
    const unit = await updateResidence(actor, decodeURIComponent(id), body, {
      ip: clientIpFromHeaders(req.headers),
    });

    // Return updated aggregate KPIs alongside the saved unit.
    const [allUnits, allLeads] = await Promise.all([
      prisma.residence.findMany({ select: { status: true, type: true, priceUsd: true } }),
      prisma.enquiry.findMany({ select: { crmStatus: true, createdAt: true } }),
    ]);
    return NextResponse.json({ unit, kpis: computeKpis(allUnits, allLeads) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const actor = await requireActor();
    const { id } = await ctx.params;
    const result = await deleteResidence(actor, decodeURIComponent(id), {
      ip: clientIpFromHeaders(req.headers),
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
