import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ApiError } from "./errors";

/** Map thrown service errors to JSON responses. */
export function jsonError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message, details: error.details ?? null },
      { status: error.status }
    );
  }
  if (error instanceof ZodError) {
    const first = error.issues[0];
    const path = first && first.path.length > 0 ? `${first.path.join(".")}: ` : "";
    return NextResponse.json(
      {
        error: first ? `${path}${first.message}` : "Validation failed.",
        details: error.flatten(),
      },
      { status: 422 }
    );
  }
  console.error("[api] Unhandled error:", error);
  return NextResponse.json({ error: "Something went wrong on the server." }, { status: 500 });
}

/** Parse a JSON request body and return a 400 on malformed JSON. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, "The request body must be valid JSON.");
  }
}
