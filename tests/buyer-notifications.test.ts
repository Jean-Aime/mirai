import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/email", () => ({ sendBuyerEmail: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    buyerReservation: { findUnique: vi.fn() },
    user: { findMany: vi.fn() },
  },
}));

import { sendBuyerEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { notifyBuyerCaseUpdate, withNotificationWarning } from "@/lib/buyer-notifications";

const db = prisma as unknown as {
  buyerReservation: { findUnique: ReturnType<typeof vi.fn> };
  user: { findMany: ReturnType<typeof vi.fn> };
};

beforeEach(() => {
  vi.mocked(sendBuyerEmail).mockResolvedValue({ transport: "resend" });
  db.buyerReservation.findUnique.mockResolvedValue({
    id: "case-1",
    buyer: { email: "buyer@example.test" },
    assignedTo: { email: "assigned@example.test", isActive: true },
  });
  db.user.findMany.mockResolvedValue([
    { email: "sales@example.test" },
    { email: "admin@example.test" },
    { email: "sales@example.test" },
  ]);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("buyer case email notifications", () => {
  it("notifies an assigned active staff member and links to the portal without private case details", async () => {
    vi.stubEnv("APP_BASE_URL", "https://mirai.example");

    const warning = await notifyBuyerCaseUpdate({
      caseId: "case-1",
      audience: "staff",
      message: "A buyer uploaded a document. Review it in the staff portal.",
    });

    expect(warning).toBeNull();
    expect(sendBuyerEmail).toHaveBeenCalledOnce();
    expect(sendBuyerEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "assigned@example.test",
        text: expect.stringContaining("https://mirai.example/admin/buyers"),
      })
    );
    const email = vi.mocked(sendBuyerEmail).mock.calls[0][0];
    expect(email.text).not.toMatch(/identity document|passport|receipt reference|private note/i);
  });

  it("notifies active sales staff when a case has no active assignee", async () => {
    db.buyerReservation.findUnique.mockResolvedValue({
      id: "case-1",
      buyer: { email: "buyer@example.test" },
      assignedTo: null,
    });

    await notifyBuyerCaseUpdate({
      caseId: "case-1",
      audience: "staff",
      message: "A buyer submitted a case.",
    });

    expect(db.user.findMany).toHaveBeenCalledOnce();
    expect(sendBuyerEmail).toHaveBeenCalledTimes(2);
    expect(vi.mocked(sendBuyerEmail).mock.calls.map(([email]) => email.to)).toEqual([
      "sales@example.test",
      "admin@example.test",
    ]);
  });

  it("returns an explicit warning when the provider fails, without throwing away the saved update", async () => {
    const logError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(sendBuyerEmail).mockRejectedValue(new Error("provider unavailable"));

    const warning = await notifyBuyerCaseUpdate({
      caseId: "case-1",
      audience: "buyer",
      message: "The case status changed.",
    });

    expect(warning).toMatch(/update was saved.*could not be delivered/i);
    expect(logError).toHaveBeenCalled();
    expect(
      withNotificationWarning("Case status updated.", warning)
    ).toContain("email notification could not be delivered");
  });
});
