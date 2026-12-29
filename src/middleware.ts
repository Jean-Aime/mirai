import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { rateLimit } from "@/lib/rate-limit";
import { isFrontendOnly } from "@/lib/demo-mode";
import { ApiError } from "@/lib/errors";

function crossSiteRejected(req: NextRequest): NextResponse | null {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return null;
  if (!req.nextUrl.pathname.startsWith("/api/")) return null;

  if (req.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  }
  const origin = req.headers.get("origin");
  if (!origin) return null;
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return NextResponse.json({ error: "Request origin is not valid." }, { status: 403 });
  }
  const host =
    req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  if (originUrl.host !== host || originUrl.protocol !== `${proto}:`) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  return null;
}

// First line of defence: block unauthenticated access to /admin/** pages and
// /api/admin/** handlers. Each handler and page still verifies the session and
// role on the server (see src/lib/authz.ts, src/lib/rbac.ts).
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const csrf = crossSiteRejected(req);
  if (csrf) return csrf;

  if (
    isFrontendOnly() &&
    (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/api/admin") ||
      pathname.startsWith("/account") ||
      pathname.startsWith("/api/account") ||
      pathname.startsWith("/api/auth")
    )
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
  if (
    pathname === "/api/auth/callback/credentials" &&
    req.method === "POST"
  ) {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
    let limited;
    try {
      limited = await rateLimit(`login-ip:${ip}`, 10, 10 * 60 * 1000);
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }
    if (!limited.success) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
      );
    }
    return NextResponse.next();
  }

  const isAdminLogin = pathname === "/admin/login";
  const isAdminTwoFactorPage = pathname === "/admin/security/2fa";
  const isAdminTwoFactorApi =
    pathname === "/api/admin/two-factor/setup" ||
    pathname === "/api/admin/two-factor/verify";
  const isAdminApi = pathname.startsWith("/api/admin");
  const isAdminPath = pathname.startsWith("/admin");
  const isBuyerPath = pathname === "/account" || pathname.startsWith("/account/");
  const isBuyerApi = pathname.startsWith("/api/account");
  const isBuyerPublicPage =
    pathname === "/account/login" ||
    pathname === "/account/register" ||
    pathname === "/account/invite" ||
    pathname === "/account/verify-email" ||
    pathname === "/account/forgot-password" ||
    pathname === "/account/reset-password";
  const isBuyerPublicApi =
    pathname === "/api/account/register" ||
    pathname === "/api/account/email/verify" ||
    pathname === "/api/account/email/verify-otp" ||
    pathname === "/api/account/email/resend" ||
    pathname === "/api/account/password/forgot" ||
    pathname === "/api/account/password/reset" ||
    pathname === "/api/account/invitations/preview" ||
    pathname === "/api/account/invitations/accept";
  const isBuyerTwoFactorPage = pathname === "/account/security/2fa";
  const isBuyerTwoFactorApi =
    pathname === "/api/account/two-factor/setup" ||
    pathname === "/api/account/two-factor/verify";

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

  if (isAdminLogin) {
    if (token && token.accountType !== "BUYER") return NextResponse.redirect(new URL("/admin", req.url));
    return NextResponse.next();
  }

  if (isAdminTwoFactorPage) {
    return NextResponse.redirect(
      new URL(token?.accountType === "STAFF" ? "/admin" : "/account/login", req.url)
    );
  }
  if (isAdminTwoFactorApi) {
    return NextResponse.json(
      { error: "Staff authenticator setup is no longer available." },
      { status: 410 }
    );
  }

  if (isBuyerTwoFactorPage) {
    return NextResponse.redirect(
      new URL(token?.accountType === "BUYER" ? "/account" : "/account/login", req.url)
    );
  }
  if (isBuyerTwoFactorApi) {
    return NextResponse.json(
      { error: "Buyer authenticator setup is no longer available." },
      { status: 410 }
    );
  }

  if (isBuyerPublicApi) return NextResponse.next();

  if (isBuyerPublicPage) {
    if (token?.accountType === "BUYER" && token.buyerEmailVerified) {
      return NextResponse.redirect(new URL("/account", req.url));
    }
    return NextResponse.next();
  }

  if (isBuyerPath || isBuyerApi) {
    if (!token || token.accountType !== "BUYER") {
      if (isBuyerApi) return NextResponse.json({ error: "Buyer sign-in required" }, { status: 401 });
      return NextResponse.redirect(new URL("/account/login", req.url));
    }
    if (!token.buyerEmailVerified) {
      if (isBuyerApi) {
        return NextResponse.json(
          { error: "Verify your email address before using the buyer portal." },
          { status: 403 }
        );
      }
      return NextResponse.redirect(new URL("/account/login?verify=1", req.url));
    }
    return NextResponse.next();
  }

  if (isAdminPath || isAdminApi) {
    if (!token || token.accountType !== "STAFF") {
      if (isAdminApi) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const loginUrl = new URL("/account/login", req.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/account/:path*",
    "/api/account/:path*",
    "/api/auth/:path*",
  ],
};
