import { redirect } from "next/navigation";
import { ApiError } from "@/lib/errors";
import { getBuyerSessionActor } from "@/lib/authz";

export async function requireBuyerPageActor() {
  const actor = await getBuyerSessionActor();
  if (!actor) redirect("/account/login");
  if (!actor.emailVerified) {
    throw new ApiError(403, "Verify your email address before using the buyer portal.");
  }
  return actor;
}
