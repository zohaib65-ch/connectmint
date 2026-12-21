// Next 16 Proxy (formerly middleware). Only optimistic checks: is there a session cookie? Real authorisation
// happens in the API (or the mock adapter). Also sets security headers.

import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "cm_session";
const LAST_CAMP_COOKIE = "cm_last_camp";
const SLUG = /^[a-z0-9-]{1,40}$/;

function withHeaders(response: NextResponse): NextResponse {
  response.headers.set("Referrer-Policy", "same-origin");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(), payment=()");
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/") {
    const last = request.cookies.get(LAST_CAMP_COOKIE)?.value;
    const target = !signedIn ? "/login" : last && SLUG.test(last) ? `/c/${last}/home` : "/communities";
    return withHeaders(NextResponse.redirect(new URL(target, request.url)));
  }

  const isProtected = pathname.startsWith("/c/") || pathname === "/communities" || pathname === "/homeconnect" || pathname.startsWith("/homeconnect/") || pathname === "/business" || pathname.startsWith("/business/");
  if (isProtected && !signedIn) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return withHeaders(NextResponse.redirect(login));
  }

  if (pathname === "/login" && signedIn) {
    return withHeaders(NextResponse.redirect(new URL("/", request.url)));
  }

  const response = withHeaders(NextResponse.next());
  // MNT-08 email deep links carry a one-time token in the path: never leak it as a referrer or cache the page.
  if (pathname.startsWith("/m/")) {
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
  }
  const campSlug = pathname.match(/^\/c\/([^/]+)/)?.[1];
  if (signedIn && campSlug && SLUG.test(campSlug) && request.cookies.get(LAST_CAMP_COOKIE)?.value !== campSlug) {
    // Remembered so "/" reopens the last camp. The camp layout still checks membership on every request.
    response.cookies.set(LAST_CAMP_COOKIE, campSlug, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|brand/|sw.js|manifest.webmanifest|mock/).*)"],
};
