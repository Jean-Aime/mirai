import bcrypt from "bcryptjs";
import { prisma } from "../prisma";
import { rateLimit } from "../rate-limit";
import { buyerProductionConfigured } from "../buyer-config";
import type { Role } from "@prisma/client";

export interface BuyerAuthResult {
  id: string;
  email: string;
  name: string;
  role: Role;
  sessionVersion: number;
  accountType: "BUYER";
  buyerEmailVerified: boolean;
}

/**
 * Verify buyer credentials for Auth.js. Production fails closed until email
 * delivery, private storage, shared rate limits and AUTH_SECRET are configured.
 * Unverified email addresses cannot sign in or reach buyer records.
 */
export async function authenticateBuyer(credentials: {
  email?: unknown;
  password?: unknown;
}): Promise<BuyerAuthResult | null> {
  if (process.env.NODE_ENV === "production" && !buyerProductionConfigured()) return null;

  const email = String(credentials.email ?? "").trim().toLowerCase();
  const password = String(credentials.password ?? "");
  if (!email || !password) return null;

  const limited = await rateLimit(`buyer-login:${email}`, 5, 10 * 60 * 1000);
  if (!limited.success) return null;

  const buyer = await prisma.buyerAccount.findUnique({ where: { email } });
  if (!buyer || !buyer.isActive || !buyer.emailVerifiedAt) return null;
  if (!(await bcrypt.compare(password, buyer.passwordHash))) return null;

  return {
    id: buyer.id,
    email: buyer.email,
    name: buyer.name,
    role: "VIEWER",
    sessionVersion: buyer.sessionVersion,
    accountType: "BUYER",
    buyerEmailVerified: true,
  };
}
