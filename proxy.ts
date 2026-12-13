import { NextResponse, type NextRequest } from "next/server";
import { isIndexableHost, localeHeader, privatePaths, publicLanguage } from "@/lib/site";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const language = publicLanguage(pathname);
  const headers = new Headers(request.headers);
  headers.delete(localeHeader);
  if (language) headers.set(localeHeader, language);
  const response = NextResponse.next({ request: { headers } });
  const restricted = privatePaths.some(path => pathname === path || pathname.startsWith(path + "/"));
  if (restricted || !isIndexableHost(request.headers.get("host") ?? request.nextUrl.host)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
