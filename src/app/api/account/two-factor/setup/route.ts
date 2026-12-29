import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Buyer authenticator setup is no longer available." },
    { status: 410 }
  );
}
