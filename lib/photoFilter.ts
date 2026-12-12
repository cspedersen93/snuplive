// Udvalget af billeder til en vare: slørede billeder fra, ens billeder fra, og en beskæring, der sætter varen i midten.
// Billedet selv bliver ikke ændret (ingen farver, lys eller retouch). Der vælges kun, og der skæres kun til.
// Ingen imports, så filen kan testes for sig selv.

/** Bredde og højde på den lille gråtoneudgave, som skarphed og fingeraftryk måles på. */
export const GRAY_W = 128;
export const GRAY_H = 160;

/** Et billede er sløret, når det er under så stor en del af det skarpeste billedes skarphed. */
export const BLUR_SHARE = 0.6;
/** To billeder er ens, når højst så mange af fingeraftrykkets 128 felter er forskellige. */
export const SAME_MAX = 26;

/** Gennemsnittet af gråtonerne i et gitter på w × h felter. */
function grid(g: ArrayLike<number>, gw: number, gh: number, w: number, h: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * gh) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * gh) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * gw) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * gw) / w));
      let sum = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) sum += g[yy * gw + xx];
      out.push(sum / ((y1 - y0) * (x1 - x0)));
    }
  }
  return out;
}

/**
 * Billedets fingeraftryk: 128 felter (0 eller 1), der siger, om billedet bliver lysere mod højre og nedad.
 * To billeder af det samme, taget lige efter hinanden, får næsten samme fingeraftryk, også hvis lyset skifter lidt.
 */
export function signature(gray: ArrayLike<number>, gw = GRAY_W, gh = GRAY_H): string {
  const a = grid(gray, gw, gh, 9, 8);
  const b = grid(gray, gw, gh, 8, 9);
  let s = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s += a[y * 9 + x + 1] > a[y * 9 + x] ? "1" : "0";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s += b[(y + 1) * 8 + x] > b[y * 8 + x] ? "1" : "0";
  return s;
}

/** Hvor mange felter to fingeraftryk er forskellige i. Mangler et af dem, tæller billederne som forskellige. */
export function distance(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b || a.length !== b.length) return 128;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

export function sameShot(a: string | null | undefined, b: string | null | undefined, max = SAME_MAX) {
  return distance(a, b) <= max;
}

/** Skarphed: variansen af kanterne i gråtoneudgaven (højere er skarpere). */
export function sharpnessOf(g: ArrayLike<number>, w = GRAY_W, h = GRAY_H): number {
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
      sum += lap;
      sq += lap * lap;
      n++;
    }
  }
  if (!n) return 0;
  const mean = sum / n;
  return sq / n - mean * mean;
}

export interface Shot {
  sharp: number;
  sig?: string | null;
}

/** Numrene på de billeder, der ikke er slørede: mindst 60 % så skarpe som det skarpeste. */
export function notBlurry<T extends Shot>(shots: T[], share = BLUR_SHARE): number[] {
  const best = Math.max(0, ...shots.map((s) => s.sharp));
  return shots.map((_, i) => i).filter((i) => shots[i].sharp >= best * share);
}

/**
 * Numrene på de billeder, der er værd at vælge imellem, i samme rækkefølge som de blev taget:
 * slørede billeder er væk, og af billeder, der er ens, er kun det skarpeste med.
 * `have` er fingeraftryk af billeder, varen har i forvejen. Dem skal et nyt billede heller ikke ligne.
 */
export function distinctShots<T extends Shot>(shots: T[], have: (string | null | undefined)[] = [], max = SAME_MAX): number[] {
  const ok = notBlurry(shots).sort((a, b) => shots[b].sharp - shots[a].sharp);
  const kept: number[] = [];
  for (const i of ok) {
    if (have.some((h) => sameShot(h, shots[i].sig, max))) continue;
    if (kept.some((k) => sameShot(shots[k].sig, shots[i].sig, max))) continue;
    kept.push(i);
  }
  return kept.sort((a, b) => a - b);
}

/** Hvor varen er i billedet, i procent af bredden og højden: venstre, top, højre, bund. */
export type Box = [number, number, number, number];

/** Læser en boks fra Claudes svar. null, hvis den mangler eller ikke giver mening. */
export function toBox(v: unknown): Box | null {
  if (!Array.isArray(v) || v.length !== 4) return null;
  const n = v.map((x) => (typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x) : NaN));
  if (n.some((x) => !Number.isFinite(x))) return null;
  const x1 = Math.max(0, Math.min(100, Math.min(n[0], n[2])));
  const x2 = Math.max(0, Math.min(100, Math.max(n[0], n[2])));
  const y1 = Math.max(0, Math.min(100, Math.min(n[1], n[3])));
  const y2 = Math.max(0, Math.min(100, Math.max(n[1], n[3])));
  // En boks på under 8 % af billedet på en led er for lille til at stole på.
  if (x2 - x1 < 8 || y2 - y1 < 8) return null;
  return [x1, y1, x2, y2];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Varen skal fylde ca. så meget af det færdige billede på den led, der er tættest på kanten. */
export const FILL = 0.78;
/** Der zoomes højst så meget ind i forhold til det største udsnit, billedet kan give (ellers bliver billedet grynet). */
export const MAX_ZOOM = 2;

/** Det største udsnit i formatet `aspect` (bredde / højde), midt i billedet. Det er sådan, billederne blev skåret før. */
export function centerRect(sw: number, sh: number, aspect = 4 / 5): Rect {
  const w = Math.min(sw, sh * aspect);
  const h = w / aspect;
  return { x: (sw - w) / 2, y: (sh - h) / 2, w, h };
}

/**
 * Udsnittet, der sætter varen i midten: så stort, at varen fylder ca. 78 % af billedet, aldrig større end billedet
 * og aldrig mere end 2 × zoom. Uden boks: udsnittet midt i billedet, som før.
 */
export function cropAround(box: Box | null, sw: number, sh: number, aspect = 4 / 5): Rect {
  const full = centerRect(sw, sh, aspect);
  if (!box) return full;
  const bx = (box[0] / 100) * sw;
  const by = (box[1] / 100) * sh;
  const bw = ((box[2] - box[0]) / 100) * sw;
  const bh = ((box[3] - box[1]) / 100) * sh;
  let w = Math.max(bw / FILL, (bh / FILL) * aspect);
  w = Math.min(full.w, Math.max(full.w / MAX_ZOOM, w));
  const h = w / aspect;
  const x = Math.max(0, Math.min(sw - w, bx + bw / 2 - w / 2));
  const y = Math.max(0, Math.min(sh - h, by + bh / 2 - h / 2));
  return { x, y, w, h };
}

/** Læser JSON ud af Claudes svar (der kan stå lidt tekst omkring). null, hvis der ikke er noget. */
export function jsonIn(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const j = JSON.parse(text.slice(start, end + 1)) as unknown;
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
