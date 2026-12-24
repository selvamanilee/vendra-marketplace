import { NextResponse, type NextRequest } from "next/server";

const RAZORPAY = "https://*.razorpay.com";
const CASHFREE = "https://*.cashfree.com";
const BLOB = "https://*.public.blob.vercel-storage.com";

/** Sends a per-request nonce policy with every page. Authorisation happens in pages and services, not here. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://checkout.razorpay.com https://sdk.cashfree.com${dev ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes are needed for animation; they cannot run code.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${BLOB} ${RAZORPAY} ${CASHFREE}`,
    `media-src 'self' blob: ${BLOB}`,
    "font-src 'self'",
    `connect-src 'self' ${RAZORPAY} ${CASHFREE} ${BLOB} https://vercel.com/api/blob${dev ? " ws:" : ""}`,
    `frame-src ${RAZORPAY} ${CASHFREE}`,
    `form-action 'self' https://accounts.google.com ${RAZORPAY} ${CASHFREE}`,
    "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'",
    ...(process.env.VERCEL ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  // Lets a layout's guard send people back to the exact page after they sign in. Always overwritten, so never client-supplied.
  const search = new URLSearchParams(request.nextUrl.search);
  search.delete("_rsc");
  headers.set("x-path", request.nextUrl.pathname + (search.size ? `?${search}` : ""));
  headers.set("content-security-policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = { matcher: [{ source: "/((?!api/|_next/static|_next/image|icons/|samples/|sw.js|offline.html|favicon.ico|manifest.webmanifest).*)" }] };
