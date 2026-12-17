import { NextResponse, type NextRequest } from "next/server";

const publicPaths = new Set(["/", "/sign-in", "/sign-up", "/verify-email", "/forgot-password"]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/sources") return NextResponse.redirect(new URL("/decks?tab=sources", request.url));
  if (["/gold", "/gold-examples", "/rules", "/inspector"].includes(pathname)) {
    const tab = pathname === "/gold" || pathname === "/gold-examples" ? "examples" : pathname === "/rules" ? "rules" : "inspector";
    return NextResponse.redirect(new URL(`/train?tab=${tab}`, request.url));
  }
  if (pathname === "/export") return NextResponse.redirect(new URL("/decks", request.url));
  if (pathname === "/workspace") return NextResponse.redirect(new URL("/create", request.url));
  if (publicPaths.has(pathname) || pathname.startsWith("/api/")) return NextResponse.next();
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};