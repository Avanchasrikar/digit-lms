import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  getDashboardPathForRole,
} from "@/lib/session-token";

const PUBLIC_PATHS = new Set(["/login", "/api/health"]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow static assets, public images, and Next internals
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".jpg") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".ico") ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/certificates/verify/")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (PUBLIC_PATHS.has(pathname)) {
    if (pathname === "/login" && session) {
      const target = session.mustChangePassword
        ? "/change-password"
        : getDashboardPathForRole(session.role);
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  // API routes return JSON 401/403 (actual DB checks also run inside each handler)
  if (pathname.startsWith("/api/")) {
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.next();
  }

  // Unauthenticated page request -> redirect to /login
  if (!session) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  // Force temporary password reset before accessing role dashboards
  if (session.mustChangePassword && pathname !== "/change-password") {
    return NextResponse.redirect(new URL("/change-password", request.url));
  }

  // Role-based URL guards
  if (pathname.startsWith("/admin") && session.role !== "ADMIN") {
    return NextResponse.redirect(new URL(getDashboardPathForRole(session.role), request.url));
  }
  if (pathname.startsWith("/instructor") && session.role !== "INSTRUCTOR") {
    return NextResponse.redirect(new URL(getDashboardPathForRole(session.role), request.url));
  }
  if (
    (pathname.startsWith("/student") || pathname.startsWith("/exam")) &&
    session.role !== "STUDENT"
  ) {
    return NextResponse.redirect(new URL(getDashboardPathForRole(session.role), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
