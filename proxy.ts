import { NextResponse, type NextRequest } from "next/server";
import { contentPolicy } from "./lib/content-policy";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    "/((?!api/|_next/|opengraph-image$|robots\\.txt$|sitemap\\.xml$|.*\\.(?:svg|jpg|ico)$).*)",
  ],
};
