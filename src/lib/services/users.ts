import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../prisma";
import { ApiError } from "../errors";
import { assertPermission } from "../rbac";
import { logAudit, snapshot } from "../audit";
import { userInviteSchema, userUpdateSchema } from "../validators";
import type { Actor } from "../types";
import type { ServiceMeta } from "./residences";

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  createdAt: true,
} as const;

function generatePassword(): string {
  return `Almasi-${crypto.randomBytes(4).toString("hex")}`;
}

/** Invite a team member (SUPER_ADMIN only). Returns the temporary password once. */
export async function inviteUser(actor: Actor, rawInput: unknown, meta: ServiceMeta = {}) {
  assertPermission(actor, "manageUsers");
  const input = userInviteSchema.parse(rawInput);

  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw new ApiError(409, "A team member with this email already exists.");

  const tempPassword = input.password && input.password.length > 0 ? input.password : generatePassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);

  const created = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      passwordHash,
      isActive: true,
    },
    select: SAFE_USER_SELECT,
  });

  await logAudit(prisma, {
    actor,
    entityType: "User",
    entityId: created.id,
    action: "INVITE",
    after: snapshot(created),
    ipAddress: meta.ip ?? null,
  });

  return { user: created, tempPassword };
}

/** Change a user's role, deactivate them or revoke their sessions. SUPER_ADMIN only. */
export async function updateUser(
  actor: Actor,
  id: string,
  rawInput: unknown,
  meta: ServiceMeta = {}
) {
  assertPermission(actor, "manageUsers");
  const input = userUpdateSchema.parse(rawInput);

  const target = await prisma.user.findUnique({
    where: { id },
    select: { ...SAFE_USER_SELECT, sessionVersion: true, passwordHash: true },
  });
  if (!target) throw new ApiError(404, "Team member not found.");

  if (id === actor.id) {
    if (input.role && input.role !== target.role) {
      throw new ApiError(422, "You cannot change your own role. Ask another Super Admin.");
    }
    if (input.isActive === false) {
      throw new ApiError(422, "You cannot deactivate your own account.");
    }
    if (input.revokeSessions) {
      throw new ApiError(422, "You cannot revoke your own sessions from here.");
    }
  }

  const nextRole = input.role ?? target.role;
  const nextActive = input.isActive ?? target.isActive;
  const losesSuperAdmin =
    target.role === "SUPER_ADMIN" && (nextRole !== "SUPER_ADMIN" || !nextActive);
  if (losesSuperAdmin) {
    const otherAdmins = await prisma.user.count({
      where: { role: "SUPER_ADMIN", isActive: true, id: { not: id } },
    });
    if (otherAdmins === 0) {
      throw new ApiError(422, "At least one active Super Admin must remain.");
    }
  }

  const data: { role?: typeof nextRole; isActive?: boolean; sessionVersion?: { increment: number } } = {};
  if (input.role !== undefined) data.role = nextRole;
  if (input.isActive !== undefined) data.isActive = nextActive;
  if (input.revokeSessions || input.isActive === false) data.sessionVersion = { increment: 1 };

  const before = snapshot(target);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.user.update({ where: { id }, data, select: SAFE_USER_SELECT });
    await logAudit(tx, {
      actor,
      entityType: "User",
      entityId: id,
      action: input.revokeSessions ? "REVOKE" : "UPDATE",
      before,
      after: snapshot(row),
      ipAddress: meta.ip ?? null,
    });
    return row;
  });

  return updated;
}
