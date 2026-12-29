import { afterEach, describe, expect, it, vi } from "vitest";
import { rateLimit, resetMemoryRateLimits } from "@/lib/rate-limit";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetMemoryRateLimits();
});

describe("production shared rate limiting", () => {
  it("fails closed when Upstash is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");

    await expect(rateLimit("test", 5, 60_000)).rejects.toMatchObject({ status: 503 });
  });

  it("fails closed when Upstash is unavailable", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network unavailable")));

    await expect(rateLimit("test", 5, 60_000)).rejects.toMatchObject({ status: 503 });
  });

  it("fails closed when Upstash returns a failed pipeline command", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify([{ result: 1 }, { result: 1 }, { result: -1 }]), { status: 200 })
      )
    );

    await expect(rateLimit("test", 5, 60_000)).rejects.toMatchObject({ status: 503 });
  });

  it("keeps the in-memory limiter available for development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");

    await expect(rateLimit("test", 1, 60_000)).resolves.toMatchObject({ success: true });
    await expect(rateLimit("test", 1, 60_000)).resolves.toMatchObject({ success: false });
  });
});
