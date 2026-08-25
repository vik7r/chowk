import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge middleware does the cheap work only: bounce anonymous visitors away
 * from private areas before a server component renders.
 *
 * It is NOT the authorisation boundary. The cookie is checked for presence,
 * not validity — the real checks (session lookup, role, row ownership) run in
 * the route handlers and services, where the database is reachable.
 */
const PROTECTED = ["/account", "/orders", "/checkout", "/dashboard", "/admin", "/onboarding"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!PROTECTED.some((p) => pathname.startsWith(p))) return NextResponse.next();

  if (!req.cookies.get("chowk_session")) {
    const signIn = new URL("/sign-in", req.url);
    signIn.searchParams.set("next", pathname);
    return NextResponse.redirect(signIn);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
