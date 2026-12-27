import { NextResponse } from "next/server";
import { requireActor, clientIpFromHeaders } from "@/lib/authz";
import { jsonError, readJson } from "@/lib/http";
import { createFaq, saveFaqs } from "@/lib/services/content";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const faq = await createFaq(actor, body, { ip: clientIpFromHeaders(req.headers) });
    return NextResponse.json({ faq }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

// Save question text, answers, published flags and order.
export async function PUT(req: Request) {
  try {
    const actor = await requireActor();
    const body = await readJson(req);
    const faqs = await saveFaqs(actor, body, { ip: clientIpFromHeaders(req.headers) });
    return NextResponse.json({ faqs });
  } catch (error) {
    return jsonError(error);
  }
}
