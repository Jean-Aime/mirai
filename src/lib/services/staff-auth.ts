import bcrypt from "bcryptjs";
import { prisma } from "../prisma";
import { rateLimit } from "../rate-limit";
import type { Role } from "@prisma/client";

export interface StaffAuthResult {
  id: string;
  email: string;
  name: string;
  role: Role;
  sessionVersion: number;
  accountType: "STAFF";
  buyerEmailVerified: true;
}

export async function authenticateStaff(credentials: {
  email?: unknown;
  password?: unknown;
}): Promise<StaffAuthResult | null> {
  const email = String(credentials.email ?? "").trim().toLowerCase();
  const password = String(credentials.password ?? "");
  if (!email || !password) return null;

  const limited = await rateLimit(`staff-login:${email}`, 5, 10 * 60 * 1000);
  if (!limited.success) return null;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    sessionVersion: user.sessionVersion,
    accountType: "STAFF",
    buyerEmailVerified: true,
  };
}
