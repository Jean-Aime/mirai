import { auth } from "@/auth";
import { prisma } from "./prisma";
import { ApiError } from "./errors";
import type { Actor } from "./types";

/**
 * Resolve the signed-in actor from the session cookie and re-check the user
 * in the database. This makes deactivation and "revoke sessions" take effect
 * immediately, and it does not trust role data in the token alone.
 */
export async function getSessionActor(): Promise<Actor | null> {
  let session;
  try {
    session = await auth();
  } catch {
    return null;
  }

  if (!session?.user?.id || session.user.accountType !== "STAFF") return null;
  const id = session.user.id;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true, role: true, isActive: true, sessionVersion: true },
  });
  if (!user || !user.isActive) return null;
  if (user.sessionVersion !== session?.user?.sessionVersion) return null;

  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

/** For API route handlers: throw 401 when not signed in. */
export async function requireActor(): Promise<Actor> {
  const actor = await getSessionActor();
  if (!actor) throw new ApiError(401, "Unauthorized");
  return actor;
}

export interface BuyerActor {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  country: string | null;
  twoFactorEnabled: boolean;
  twoFactorVerified: boolean;
}

export async function getBuyerSessionActor(): Promise<BuyerActor | null> {
  const session = await auth();
  if (!session?.user?.id || session.user.accountType !== "BUYER") return null;

  const buyer = await prisma.buyerAccount.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      country: true,
      isActive: true,
      sessionVersion: true,
      twoFactorEnabled: true,
    },
  });
  if (!buyer?.isActive || buyer.sessionVersion !== session.user.sessionVersion) return null;

  return {
    id: buyer.id,
    email: buyer.email,
    name: buyer.name,
    phone: buyer.phone,
    country: buyer.country,
    twoFactorEnabled: buyer.twoFactorEnabled,
    twoFactorVerified: session.user.twoFactorVerified,
  };
}

export async function requireBuyerActor(options: { allowUnverifiedTwoFactor?: boolean } = {}): Promise<BuyerActor> {
  const actor = await getBuyerSessionActor();
  if (!actor) throw new ApiError(401, "Buyer sign-in required");
  if (!options.allowUnverifiedTwoFactor && (!actor.twoFactorEnabled || !actor.twoFactorVerified)) {
    throw new ApiError(403, "Complete two-factor authentication setup before using the buyer portal");
  }
  return actor;
}

export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") ?? "unknown";
}
