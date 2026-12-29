import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { resetMemoryRateLimits } from "@/lib/rate-limit";
import { authenticateUnified } from "@/lib/services/unified-auth";

const email = `staff-password-${Date.now()}@example.test`;
const password = "StaffPasswordTest123!";
let userId: string;

function assertLocalTestDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required for staff authentication tests.");
  const hostname = new URL(databaseUrl).hostname.replace(/^\[|\]$/g, "");
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
    throw new Error("Staff authentication tests may only run against a local PostgreSQL database.");
  }
}

beforeAll(async () => {
  assertLocalTestDatabase();
  vi.stubEnv("AUTH_SECRET", "test-auth-secret-for-mirai-staff-auth");
  const user = await prisma.user.create({
    data: {
      email,
      name: "Staff Password Test",
      passwordHash: await bcrypt.hash(password, 4),
    },
    select: { id: true },
  });
  userId = user.id;
});

beforeEach(() => {
  resetMemoryRateLimits();
});

afterAll(async () => {
  if (userId) {
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  vi.unstubAllEnvs();
});

describe("staff password authentication", () => {
  it("allows password-only sign-in even if a legacy authenticator was enabled", async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });
    expect(await authenticateUnified({ email, password })).toMatchObject({
      accountType: "STAFF",
      email,
    });
  });
});
