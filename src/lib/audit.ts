import type { Prisma, PrismaClient } from "@prisma/client";
import type { Actor } from "./types";

type Db = PrismaClient | Prisma.TransactionClient;

export interface AuditParams {
  actor: Actor;
  entityType: string;
  entityId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "INVITE" | "REVOKE" | "LOGIN" | string;
  before?: unknown;
  after?: unknown;
  ipAddress?: string | null;
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/** Write an audit entry. Never pass password hashes or secrets in before/after. */
export async function logAudit(db: Db, params: AuditParams) {
  return db.auditLog.create({
    data: {
      actorId: params.actor.id,
      actorRole: params.actor.role as never,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      beforeJson: toJson(params.before),
      afterJson: toJson(params.after),
      ipAddress: params.ipAddress ?? null,
    },
  });
}

/** Strip timestamps so audit diffs stay readable. */
export function snapshot(row: object): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  delete copy.createdAt;
  delete copy.updatedAt;
  return copy;
}
