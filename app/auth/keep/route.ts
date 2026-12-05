import { NextResponse, type NextRequest } from "next/server";

// Login-cookies, som siden selv skriver i browseren (når man logger ind med koden, og hver gang login bliver fornyet i en åben fane),
// lever højst 7 dage i Safari, uanset hvad vi beder om. Cookies, serveren sætter, har ikke den grænse.
// Her sender serveren de samme cookies tilbage, så man bliver ved med at være logget ind på enheden.
// Værdierne ændres ikke, og der står ikke andet i svaret, så kaldet kan ikke bruges til noget af andre.
const AUTH_COOKIE = /^sb-[a-z0-9]+-auth-token(\.\d+)?$/;
const YEAR = 400 * 24 * 60 * 60;

export const dynamic = "force-dynamic";

export function POST(request: NextRequest) {
  const res = new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });
  for (const c of request.cookies.getAll()) {
    // Samme indstillinger, som login selv bruger (@supabase/ssr), så browseren ser det som den samme cookie.
    if (AUTH_COOKIE.test(c.name) && c.value) res.cookies.set(c.name, c.value, { path: "/", sameSite: "lax", httpOnly: false, maxAge: YEAR });
  }
  return res;
}
