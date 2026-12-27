import { NextResponse } from "next/server";
import { createEnquiry } from "@/lib/services/enquiries";
import { jsonError, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { isFrontendOnly } from "@/lib/demo-mode";

export const dynamic = "force-dynamic";

// Public enquiry intake used by /enquire, /location, /amenities and /buying.
// Rate limited per IP: 5 submissions per 10 minutes.
export async function POST(req: Request) {
  if (isFrontendOnly()) {
    return NextResponse.json(
      { error: "Enquiries are not connected in this frontend-only preview." },
      { status: 503 }
    );
  }

  try {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
    const limited = await rateLimit(`enquire:${ip}`, 5, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        {
          error:
            "Too many enquiries from this connection. Please try again shortly or message us on WhatsApp.",
        },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }

    const body = await readJson(req);
    const sourcePath =
      body && typeof body === "object" && typeof (body as { sourcePath?: unknown }).sourcePath === "string"
        ? String((body as { sourcePath: string }).sourcePath).slice(0, 200)
        : "/enquire";

    const result = await createEnquiry(body, { sourcePath });
    return NextResponse.json({ ok: true, id: result.id }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
