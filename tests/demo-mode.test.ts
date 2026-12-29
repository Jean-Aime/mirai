import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as submitEnquiry } from "../src/app/api/enquire/route";
import { getResidences, getSettings } from "../src/lib/data";
import { isFrontendOnly } from "../src/lib/demo-mode";

const originalFrontendOnly = process.env.FRONTEND_ONLY;
const originalDatabaseUrl = process.env.DATABASE_URL;

describe("frontend-only preview", () => {
  beforeEach(() => {
    process.env.FRONTEND_ONLY = "true";
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    if (originalFrontendOnly === undefined) delete process.env.FRONTEND_ONLY;
    else process.env.FRONTEND_ONLY = originalFrontendOnly;

    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it("renders from bundled demo data without a database", async () => {
    const [settings, residences] = await Promise.all([getSettings(), getResidences()]);

    expect(isFrontendOnly()).toBe(true);
    expect(settings?.email).toBe("");
    expect(residences).toHaveLength(20);
    expect(residences.find((unit) => unit.id === "A1")).toMatchObject({
      bedrooms: 2,
      status: "BOOKED",
      priceUsd: 250000,
    });
    expect(residences.find((unit) => unit.id === "A5")).toMatchObject({
      type: "THREE_BR",
      bedrooms: 3,
      status: "AVAILABLE",
      priceUsd: 320000,
    });
  });

  it("defaults to preview mode when DATABASE_URL is missing", () => {
    delete process.env.FRONTEND_ONLY;

    expect(isFrontendOnly()).toBe(true);
  });

  it("keeps preview mode when a database URL is present", () => {
    process.env.DATABASE_URL = "postgresql://preview:preview@localhost:5432/preview";

    expect(isFrontendOnly()).toBe(true);
  });

  it("does not claim to accept enquiry submissions", async () => {
    const response = await submitEnquiry(
      new Request("http://localhost/api/enquire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );

    expect(response.status).toBe(503);
  });
});
