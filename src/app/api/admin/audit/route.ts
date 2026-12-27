import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireActor } from "@/lib/authz";
import { ApiError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { can } from "@/lib/rbac";

export const dynamic = "force-dynamic";

// Audit log viewer — SUPER_ADMIN only.
export async function GET(req: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor, "viewAudit")) {
      throw new ApiError(403, "Forbidden: only a Super Admin can view audit logs.");
    }

    const params = new URL(req.url).searchParams;
    const entityType = params.get("entityType");
    const limit = Math.min(200, Math.max(1, Number(params.get("limit") ?? 100) || 100));

    const where: Prisma.AuditLogWhereInput =
      entityType && entityType !== "ALL" ? { entityType } : {};

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { actor: { select: { name: true, email: true } } },
    });

    return NextResponse.json({
      logs: logs.map((log) => ({
        id: log.id,
        actorId: log.actorId,
        actorName: log.actor?.name ?? null,
        actorEmail: log.actor?.email ?? null,
        actorRole: log.actorRole,
        entityType: log.entityType,
        entityId: log.entityId,
        action: log.action,
        beforeJson: log.beforeJson,
        afterJson: log.afterJson,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
