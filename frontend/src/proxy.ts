import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = new Set(["/login"]);
const STATIC_ASSET_RE = /\.(?:png|jpg|jpeg|webp|gif|svg|ico|woff|woff2)$/i;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname === "/favicon.ico" ||
    STATIC_ASSET_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  const hasSessionCookie =
    request.cookies.has("hk_access") ||
    request.cookies.has("__Host-hk_access") ||
    request.cookies.has("hk_refresh") ||
    request.cookies.has("__Host-hk_refresh");

  const isPublic = PUBLIC_PATHS.has(pathname);

  if (!hasSessionCookie && !isPublic) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (hasSessionCookie && isPublic) {
    if (request.nextUrl.searchParams.has("reauth")) {
      const res = NextResponse.next();
      for (const cookieName of [
        "hk_access",
        "__Host-hk_access",
        "hk_refresh",
        "__Host-hk_refresh",
        "hk_csrf",
        "__Host-hk_csrf",
      ]) {
        res.cookies.delete(cookieName);
      }
      return res;
    }
    const homeUrl = new URL("/", request.url);
    return NextResponse.redirect(homeUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|gif|svg|ico|woff|woff2)$).*)",
  ],
};
