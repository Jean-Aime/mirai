import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { rateLimit } from "@/lib/rate-limit";
import { isFrontendOnly } from "@/lib/demo-mode";

// First line of defence: block unauthenticated access to /admin/** pages and
// /api/admin/** handlers. Each handler and page still verifies the session and
// role on the server (see src/lib/authz.ts, src/lib/rbac.ts).
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    isFrontendOnly() &&
    (pathname.startsWith("/admin") || pathname.startsWith("/api/admin") || pathname.startsWith("/api/auth"))
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "The backend is not connected in this frontend-only preview." },
        { status: 503 }
      );
    }
    return NextResponse.redirect(new URL("/", req.url));
  }

  // Rate limit sign-in attempts per IP (10 per 10 minutes) before Auth.js runs.
  if (pathname === "/api/auth/callback/credentials" && req.method === "POST") {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
    const limited = await rateLimit(`login-ip:${ip}`, 10, 10 * 60 * 1000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    return NextResponse.next();
  }

  const isLogin = pathname === "/admin/login";
  const isApi = pathname.startsWith("/api/admin");

  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const secureCookie = proto === "https";

  let token = null;
  try {
    token = await getToken({
      req,
      secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
      secureCookie,
    });
  } catch {
    token = null;
  }

  if (isLogin) {
    if (token) return NextResponse.redirect(new URL("/admin", req.url));
    return NextResponse.next();
  }

  if (!token) {
    if (isApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/admin/login", req.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/api/auth/callback/credentials"],
};
