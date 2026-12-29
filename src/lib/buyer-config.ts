import { ApiError } from "./errors";

export interface BuyerPortalConfig {
  mode: "production" | "development";
  ready: boolean;
  issues: string[];
}

function value(name: string): string {
  return (process.env[name] ?? "").trim();
}

function isPlaceholder(input: string): boolean {
  return /^(replace-with|changeme|change-me|todo|your-|example)/i.test(input) || input.length === 0;
}

/**
 * Configuration required before buyer accounts and private document uploads
 * are enabled in production. Development keeps local disk and an on-disk email
 * outbox so the flow can be tested without external services.
 */
export function getBuyerPortalConfig(): BuyerPortalConfig {
  const mode = process.env.NODE_ENV === "production" ? "production" : "development";
  const issues: string[] = [];

  const authSecret = value("AUTH_SECRET");
  if (authSecret.length < 32 || isPlaceholder(authSecret)) {
    issues.push("AUTH_SECRET must be a random value of at least 32 characters.");
  }
  if (!value("DATABASE_URL")) {
    issues.push("DATABASE_URL must point to the production PostgreSQL database.");
  }

  if (mode === "production") {
    if (isFrontendOnlyPreview()) {
      issues.push("FRONTEND_ONLY must be off for the buyer portal.");
    }
    if (!value("RESEND_API_KEY") || isPlaceholder(value("RESEND_API_KEY")) || !value("EMAIL_FROM")) {
      issues.push(
        "RESEND_API_KEY and EMAIL_FROM are required to send account verification and password-recovery email."
      );
    }
    const appBaseUrl = value("APP_BASE_URL");
    if (!appBaseUrl) {
      issues.push("APP_BASE_URL must be the canonical HTTPS origin used for account verification and recovery links.");
    } else {
      try {
        const url = new URL(appBaseUrl);
        const hostname = url.hostname.toLowerCase();
        const isLocalHost =
          ["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0", "example.com"].includes(hostname) ||
          /\.(localhost|local|example|test|invalid)$/.test(hostname) ||
          hostname.startsWith("your-");
        if (
          url.protocol !== "https:" ||
          url.origin !== appBaseUrl.replace(/\/$/, "") ||
          url.username ||
          url.password ||
          url.search ||
          url.hash ||
          isLocalHost
        ) {
          issues.push("APP_BASE_URL must be a canonical HTTPS origin with no path, credentials, query, or fragment.");
        }
      } catch {
        issues.push("APP_BASE_URL must be a valid canonical HTTPS origin.");
      }
    }
    const privateToken = value("VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN");
    const publicToken = value("VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN");
    if (!privateToken || isPlaceholder(privateToken)) {
      issues.push(
        "VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN must come from a private Vercel Blob store for encrypted buyer documents."
      );
    }
    if (!publicToken || isPlaceholder(publicToken)) {
      issues.push(
        "VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN must come from a separate public Vercel Blob store for gallery media."
      );
    }
    if (privateToken && publicToken && privateToken === publicToken) {
      issues.push(
        "VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN and VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN must be different store tokens."
      );
    }
    if (!value("UPSTASH_REDIS_REST_URL") || !value("UPSTASH_REDIS_REST_TOKEN")) {
      issues.push(
        "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required for shared serverless rate limits."
      );
    }
  }

  return { mode, ready: issues.length === 0, issues };
}

function isFrontendOnlyPreview(): boolean {
  return process.env.FRONTEND_ONLY === "true";
}

/** Fail closed in production when required buyer portal services are missing. */
export function assertBuyerPortalReady(): void {
  const config = getBuyerPortalConfig();
  if (!config.ready) {
    throw new ApiError(
      503,
      `The buyer portal is not enabled. Fix this configuration first: ${config.issues.join(" ")}`
    );
  }
}

export function buyerProductionConfigured(): boolean {
  return getBuyerPortalConfig().ready;
}
