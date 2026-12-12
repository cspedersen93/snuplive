import { fail, json } from "@/lib/api";
import { askClaude, rateLimiter, validImages } from "@/lib/claude";
import { category, sizeText } from "@/lib/format";
import { jsonIn, toBox, type Box } from "@/lib/photoFilter";
import { createClient, getUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IMAGES = 8;
// Små JPEG-billeder (512 × 640) fylder typisk 20-60 kB. Base64 gør dem en tredjedel større.
const MAX_B64 = 300_000;

// Bremse mod mange kald fra samme sælger på kort tid.
const tooMany = rateLimiter(20, 60_000);
// "Film bunken" spørger én gang pr. vare, og en bunke kan være 24 varer.
const tooManyBoxes = rateLimiter(60, 10 * 60_000);

/** Sådan skal Claude sige, hvor varen er, så billedet kan skæres til med varen i midten. */
const BOX_HOW =
  "En boks er fire hele tal fra 0 til 100: [venstre, top, højre, bund] i procent af billedets bredde og højde. " +
  "Boksen skal ligge tæt om hele varen og kun varen: ikke sælgeren, hænder, gulv eller andre ting.";

/**
 * Claude vælger det billede, hvor tingen ses bedst, og siger, hvor i billedet tingen er.
 * Svarer { pick: 1..n, box } (nummeret på billedet og boksen om tingen, eller box: null), { pick: 0 } (tingen ses ikke
 * på nogen af dem) eller { pick: null } (Claude er ikke sat op eller svarede ikke; studiet vælger så selv).
 * Med mode "video" vælges op til 4 billeder til en videoannonce, og med mode "box" findes varen på billeder, der er valgt.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const uid = await getUserId(supabase);
  if (!uid) return fail("Log ind først.", 401);

  const body = (await req.json().catch(() => null)) as { itemId?: unknown; images?: unknown; mode?: unknown } | null;
  const itemId = typeof body?.itemId === "string" ? body.itemId : "";
  const images = Array.isArray(body?.images) ? body.images : [];
  if (!images.length || images.length > MAX_IMAGES) return fail("Forkert antal billeder.", 400);
  if (!validImages(images, MAX_IMAGES, MAX_B64)) return fail("Billederne kunne ikke læses.", 400);
  if (body?.mode === "video") return videoPick(supabase, uid, images);
  if (body?.mode === "box") return boxes(supabase, uid, images);
  if (!UUID.test(itemId)) return fail("Ukendt vare.", 400);

  const { data: item } = await supabase
    .from("items")
    .select("id,name,size,condition,category,seller_id,show:shows!items_show_id_fkey(status,category,ended_at)")
    .eq("id", itemId)
    .maybeSingle();
  const it = item as unknown as {
    name: string;
    size: string | null;
    condition: string | null;
    category: string | null;
    seller_id: string;
    show: { status: string; category: string; ended_at: string | null } | null;
  } | null;
  if (!it || it.seller_id !== uid || !it.show) return fail("Varen findes ikke.", 404);
  // Kun mens showet kører (eller lige er slut: billederne af den sidste ting sendes, når showet afsluttes).
  const justEnded = it.show.status === "ended" && it.show.ended_at && Date.now() - new Date(it.show.ended_at).getTime() < 5 * 60_000;
  if (it.show.status !== "live" && !justEnded) return fail("Showet kører ikke.", 409);
  if (tooMany(uid)) return fail("For mange billeder på kort tid.", 429);

  const cat = category(it.category ?? it.show.category);
  const what = [it.name, sizeText(it.size)?.replace(/^Str\./, "str.") ?? "", it.condition ?? "", cat.word].filter(Boolean).join(", ");
  const r = await askClaude(
    images,
    `Billederne er taget fra et live-videoshow, hvor en sælger viser en brugt ting frem: "${what}". ` +
      "Vælg det billede, der er bedst som produktbillede i en annonce for tingen: tingen skal være det, man ser først, " +
      "være skarp og i fokus og gerne fylde meget. Sælgeren må godt være med, men et billede, hvor man mest ser sælgeren, " +
      "eller hvor tingen er sløret, skåret over eller halvt skjult, dur ikke. " +
      BOX_HOW +
      ' Svar kun med JSON: {"pick": nummeret på billedet, "box": [venstre, top, højre, bund]}. ' +
      'Svar {"pick": 0}, hvis tingen ikke kan ses tydeligt på nogen af billederne.',
  );
  if ("why" in r) return json({ pick: null, why: r.why });
  const j = jsonIn(r.text);
  // Uden JSON i svaret læses det første tal, som før.
  const n = j ? Number(j.pick) : Number(/\d+/.exec(r.text)?.[0] ?? NaN);
  if (!Number.isInteger(n) || n < 0 || n > images.length) {
    console.error("[relived] uventet svar fra Claude på billedvalget:", r.text.slice(0, 80));
    return json({ pick: null, why: "unclear" });
  }
  return json({ pick: n, box: n > 0 ? toBox(j?.box) : null });
}

/**
 * Videoannoncer: sælgeren har filmet tingen (uden at gå live). Claude vælger op til 4 billeder til annoncen, det bedste først.
 * Svarer { picks: [3, 1, 6] } (numrene på billederne), { picks: [] } (tingen ses ikke) eller { picks: null } (Claude er ikke
 * sat op eller svarede ikke; siden vælger så selv de skarpeste).
 */
async function videoPick(supabase: Awaited<ReturnType<typeof createClient>>, uid: string, images: string[]) {
  const { data: me } = await supabase.from("profiles").select("is_seller").eq("id", uid).maybeSingle();
  if (!me?.is_seller) return fail("Bliv sælger først.", 403);
  if (tooMany(uid)) return fail("For mange billeder på kort tid.", 429);
  const r = await askClaude(
    images,
    "Billederne er taget fra en kort video, hvor en sælger filmer en brugt ting, som skal sælges i en annonce. " +
      "Vælg op til 4 billeder til annoncen, det bedste først. Det første bliver forsidebilledet: tingen skal ses tydeligt, " +
      "være i fokus og gerne fylde meget. De andre skal vise noget nyt: tingen fra en anden side eller tæt på " +
      "(fx mærke, detaljer eller fejl). Vælg aldrig to billeder, der ligner hinanden: hellere ét godt billede end tre ens. " +
      "Spring uskarpe billeder og billeder uden tingen over. " +
      BOX_HOW +
      ' Svar kun med JSON: {"picks": [{"n": 3, "box": [venstre, top, højre, bund]}, {"n": 1, "box": [...]}]}. ' +
      'Svar {"picks": []}, hvis tingen ikke kan ses på nogen af billederne.',
    { maxTokens: 600 },
  );
  if ("why" in r) return json({ picks: null, why: r.why });
  const j = jsonIn(r.text);
  const list = Array.isArray(j?.picks) ? (j.picks as unknown[]) : null;
  if (!list) {
    console.error("[relived] uventet svar fra Claude på billedvalget (video):", r.text.slice(0, 80));
    return json({ picks: null, why: "unclear" });
  }
  const picks: number[] = [];
  const found: (Box | null)[] = [];
  for (const raw of list) {
    const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : { n: raw };
    const n = Number(o.n);
    if (!Number.isInteger(n) || n < 1 || n > images.length || picks.includes(n) || picks.length >= 4) continue;
    picks.push(n);
    found.push(toBox(o.box));
  }
  return json({ picks, boxes: found });
}

/**
 * Billederne er allerede valgt (fx i "Film bunken"). Claude siger, hvor varen er på hvert billede, så de kan skæres til,
 * og hvilke billeder der ikke skal med: slørede, uden varen, eller næsten magen til et tidligere.
 * Svarer { boxes: [boks eller null pr. billede], drop: [numre fra 1] } eller { boxes: null } (Claude svarede ikke).
 */
async function boxes(supabase: Awaited<ReturnType<typeof createClient>>, uid: string, images: string[]) {
  if (images.length > 4) return fail("Forkert antal billeder.", 400);
  const { data: me } = await supabase.from("profiles").select("is_seller").eq("id", uid).maybeSingle();
  if (!me?.is_seller) return fail("Bliv sælger først.", 403);
  if (tooManyBoxes(uid)) return fail("For mange billeder på kort tid.", 429);
  const r = await askClaude(
    images,
    `De ${images.length} billeder er af den samme brugte vare og skal bruges i en annonce. Find varen på hvert billede. ` +
      BOX_HOW +
      " Sig også, hvilke billeder der ikke skal med: billeder, hvor varen er sløret eller ikke ses tydeligt, og billeder, der " +
      "ligner et tidligere billede (samme side af varen fra næsten samme afstand). Behold altid mindst ét billede, hvis varen kan ses. " +
      'Svar kun med JSON: {"boxes": [[venstre, top, højre, bund], ...], "drop": [numre på billeder, der ikke skal med]}. ' +
      "boxes skal have én boks pr. billede i rækkefølge.",
    { maxTokens: 500 },
  );
  if ("why" in r) return json({ boxes: null, why: r.why });
  const j = jsonIn(r.text);
  if (!Array.isArray(j?.boxes)) {
    console.error("[relived] uventet svar fra Claude på beskæringen:", r.text.slice(0, 80));
    return json({ boxes: null, why: "unclear" });
  }
  const list = j.boxes as unknown[];
  const out = images.map((_, i) => toBox(list[i]));
  const drop = (Array.isArray(j.drop) ? (j.drop as unknown[]) : []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= images.length);
  // Alle billeder må ikke ryge: det første, der ikke er valgt fra, bliver. Er alle valgt fra, bliver det første.
  return json({ boxes: out, drop: drop.length >= images.length ? drop.filter((n) => n !== 1) : [...new Set(drop)] });
}
