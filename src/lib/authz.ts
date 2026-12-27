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

  const id = session?.user?.id;
  if (!id) return null;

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

export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") ?? "unknown";
}
