// Serverens klokkeslæt lige nu. Bruges til nedtællinger (budsalg, lynrunde), så de ikke afhænger af telefonens ur
// eller af, hvornår siden blev hentet. Må aldrig gemmes i en cache.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ now: Date.now() }, { headers: { "cache-control": "no-store, max-age=0" } });
}
