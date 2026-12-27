// Rate limiter. Uses Upstash Redis REST when UPSTASH_REDIS_REST_URL/TOKEN are
// set, otherwise an in-memory sliding window (fine for a single local server).

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const memory = new Map<string, number[]>();

function memoryLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const stamps = (memory.get(key) ?? []).filter((t) => t > cutoff);

  if (stamps.length >= limit) {
    memory.set(key, stamps);
    const retryAfterSeconds = Math.max(1, Math.ceil((stamps[0] + windowMs - now) / 1000));
    return { success: false, remaining: 0, retryAfterSeconds };
  }

  stamps.push(now);
  memory.set(key, stamps);

  if (memory.size > 5000) {
    for (const [k, v] of memory) {
      if (!v.some((t) => t > cutoff)) memory.delete(k);
    }
  }

  return { success: true, remaining: limit - stamps.length, retryAfterSeconds: 0 };
}

async function upstashLimit(
  url: string,
  token: string,
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const redisKey = `almasi:rl:${key}`;
  const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", redisKey],
      ["PEXPIRE", redisKey, String(windowMs), "NX"],
      ["PTTL", redisKey],
    ]),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash rate limit failed with ${res.status}`);
  const data = (await res.json()) as { result: number | null }[];
  const count = Number(data[0]?.result ?? 1);
  const pttl = Number(data[2]?.result ?? windowMs);

  if (count > limit) {
    return { success: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil(pttl / 1000)) };
  }
  return { success: true, remaining: Math.max(0, limit - count), retryAfterSeconds: 0 };
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    try {
      return await upstashLimit(url, token, key, limit, windowMs);
    } catch (error) {
      console.error("[rate-limit] Upstash unavailable; using in-memory fallback.", error);
    }
  }
  return memoryLimit(key, limit, windowMs);
}

export function resetMemoryRateLimits(): void {
  memory.clear();
}
