import { ApiError } from "./errors";

/**
 * CSRF protection for state-changing API calls. Browsers send an Origin header
 * on cross-site POST/PATCH/PUT/DELETE requests. Reject mismatches and requests
 * explicitly marked cross-site. Non-browser callers without an Origin header
 * are still protected by the HTTP-only SameSite=Lax session cookie.
 */
export function assertTrustedOrigin(request: Request): void {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    throw new ApiError(403, "Cross-site request blocked.");
  }

  const origin = request.headers.get("origin");
  if (!origin) return;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new ApiError(403, "Request origin is not valid.");
  }

  const requestUrl = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? requestUrl.host;
  const proto =
    request.headers.get("x-forwarded-proto") ?? requestUrl.protocol.replace(":", "");
  if (originUrl.host !== host || originUrl.protocol !== `${proto}:`) {
    throw new ApiError(403, "Request origin is not allowed.");
  }
}
