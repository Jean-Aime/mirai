import { afterEach, describe, expect, it, vi } from "vitest";
import { getBuyerPortalConfig } from "@/lib/buyer-config";
import { appBaseUrl } from "@/lib/email";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("account-link origin", () => {
  it("uses the configured canonical origin instead of forwarded host headers", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_BASE_URL", "https://mirai.example");

    const request = new Request("https://mirai.example/api/account/register", {
      headers: { "x-forwarded-host": "attacker.example", "x-forwarded-proto": "https" },
    });

    expect(appBaseUrl(request)).toBe("https://mirai.example");
  });

  it("refuses to create production account links without a canonical origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_BASE_URL", "");

    const request = new Request("https://attacker.example/api/account/register");
    expect(() => appBaseUrl(request)).toThrow(/APP_BASE_URL/);
  });

  it("rejects configured production paths and non-HTTPS origins", () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new Request("https://mirai.example/api/account/register");

    vi.stubEnv("APP_BASE_URL", "http://mirai.example");
    expect(() => appBaseUrl(request)).toThrow(/canonical site origin/);
    vi.stubEnv("APP_BASE_URL", "https://mirai.example/account");
    expect(() => appBaseUrl(request)).toThrow(/canonical site origin/);
  });

  it("rejects placeholder production origins", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_BASE_URL", "https://your-site.example");
    expect(getBuyerPortalConfig().issues.join(" ")).toMatch(/canonical HTTPS origin/);
  });
});
