import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "./errors";

export interface BuyerEmailMessage {
  to: string;
  subject: string;
  text: string;
}

function emailConfigured(): boolean {
  const key = (process.env.RESEND_API_KEY ?? "").trim();
  const from = (process.env.EMAIL_FROM ?? "").trim();
  return Boolean(key && from && !/^(replace-with|changeme|your-)/i.test(key));
}

function outboxDir(): string {
  return path.join(process.cwd(), ".private", "email-outbox");
}

/**
 * Send an account email through Resend when configured. In development only,
 * a missing provider writes the message to the ignored local outbox so the
 * verification/reset links can be tested. Production fails closed.
 */
export async function sendBuyerEmail(
  message: BuyerEmailMessage
): Promise<{ transport: "resend" | "local-outbox" }> {
  if (emailConfigured()) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new ApiError(502, "The email service could not send the message. Try again shortly.");
    }
    return { transport: "resend" };
  }

  if (process.env.NODE_ENV === "production") {
    throw new ApiError(
      503,
      "Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM before using buyer accounts in production."
    );
  }

  const dir = outboxDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `${Date.now()}-${randomUUID()}.json`);
  await writeFile(
    file,
    JSON.stringify({ ...message, createdAt: new Date().toISOString() }, null, 2),
    { encoding: "utf8", mode: 0o600 }
  );
  return { transport: "local-outbox" };
}

/** Test helper: read the development email outbox. */
export async function readDevEmailOutbox(): Promise<
  (BuyerEmailMessage & { createdAt: string })[]
> {
  try {
    const dir = outboxDir();
    const files = (await readdir(dir)).filter((name) => name.endsWith(".json")).sort();
    const messages = [];
    for (const file of files) {
      messages.push(JSON.parse(await readFile(path.join(dir, file), "utf8")));
    }
    return messages;
  } catch {
    return [];
  }
}

export function appBaseUrl(request: Request): string {
  const configured = (process.env.APP_BASE_URL ?? "").trim();
  if (process.env.NODE_ENV === "production" && !configured) {
    throw new ApiError(503, "APP_BASE_URL must be configured before generating account links.");
  }
  if (configured) {
    let url: URL;
    try {
      url = new URL(configured);
    } catch {
      throw new ApiError(503, "APP_BASE_URL must be configured as the canonical site origin.");
    }
    if (
      url.origin !== configured.replace(/\/$/, "") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (process.env.NODE_ENV === "production" && url.protocol !== "https:")
    ) {
      throw new ApiError(503, "APP_BASE_URL must be configured as the canonical site origin.");
    }
    return url.origin;
  }
  const developmentConfigured = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (developmentConfigured) {
    try {
      return new URL(developmentConfigured).origin;
    } catch {
      throw new ApiError(503, "NEXT_PUBLIC_APP_URL must be a valid development site URL.");
    }
  }
  const forwardedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  if (forwardedHost) return `${proto}://${forwardedHost}`;
  return new URL(request.url).origin;
}
