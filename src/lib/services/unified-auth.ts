import { prisma } from "../prisma";
import { authenticateBuyer } from "./buyer-auth";
import { authenticateStaff } from "./staff-auth";

export async function authenticateUnified(credentials: {
  email?: unknown;
  password?: unknown;
}) {
  const email = String(credentials.email ?? "").trim().toLowerCase();
  if (!email) return null;

  const staffAccount = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (staffAccount) return authenticateStaff({ email, password: credentials.password });
  return authenticateBuyer({ email, password: credentials.password });
}
