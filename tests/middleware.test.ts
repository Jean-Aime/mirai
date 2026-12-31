import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-auth/jwt", () => ({ getToken: vi.fn() }));
vi.mock("@/lib/demo-mode", () => ({ isFrontendOnly: () => false }));

import { getToken } from "next-auth/jwt";
import { middleware } from "@/middleware";

describe("buyer auth middleware", () => {
  beforeEach(() => {
    vi.mocked(getToken).mockReset();
  });

  it("keeps sign-in and registration reachable with a stale verified buyer cookie", async () => {
    vi.mocked(getToken).mockResolvedValue({
      sub: "deleted-buyer",
      accountType: "BUYER",
      buyerEmailVerified: true,
    });

    for (const pathname of ["/account/login", "/account/register"]) {
      const response = await middleware(new NextRequest(`http://localhost:3000${pathname}`));
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });
});
