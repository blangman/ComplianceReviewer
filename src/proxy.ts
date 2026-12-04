import { NextResponse, type NextRequest } from "next/server";

// Fast path only: send visitors with no session cookie straight to sign-in, before any page
// renders. The real check (token valid, not expired, not signed out) is currentUser() on the
// server, which every page and action calls.
export function proxy(request: NextRequest) {
  if (request.cookies.has("cp_session")) return NextResponse.next();
  const url = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/",
    "/queue/:path*",
    "/submissions/:path*",
    "/submit/:path*",
    "/admin/:path*",
    "/batches/:path*",
    "/metrics/:path*",
    "/rules/:path*",
    "/qa/:path*",
  ],
};
