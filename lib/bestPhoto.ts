"use client";

import { GRAY_H, GRAY_W, cropAround, sharpnessOf, signature, type Box } from "@/lib/photoFilter";
import { cropTo, frameFromVideo, wholeFrame } from "@/lib/resizeImage";

// Billedet af tingen: i stedet for ét billede lige efter "Vis" tager studiet flere billeder, mens tingen vises
// (samme 15 sekunder som klippet), og vælger bagefter det bedste. Claude vælger, hvis nøglen er sat op i Vercel.
// Ellers vælger telefonen selv det skarpeste. Slørede og ens billeder sorteres fra først (lib/photoFilter.ts).

/** Hvornår der tages billeder (sekunder efter "Vis"). */
export const PHOTO_TIMES = [1.2, 3, 5, 7.5, 10, 13];

export interface PhotoCandidate {
  /** Billedet skåret midt i (1080 × 1350). Bruges, når ingen ved, hvor varen er i billedet. */
  full: Blob;
  /** Hele billedet i lille udgave (længste side 640). Det er den, Claude ser. */
  small: Blob;
  /** Hele billedet uden beskæring, så varen kan sættes i midten bagefter. */
  raw: Blob;
  /** Hvor skarpt billedet er (højere er skarpere). */
  sharp: number;
  /** Billedets fingeraftryk, så ens billeder kan sorteres fra (lib/photoFilter.ts). */
  sig: string | null;
}

/** Gråtoneudgaven (128 × 160), som skarphed og fingeraftryk måles på. */
function grayOf(src: CanvasImageSource, sw: number, sh: number): Float32Array | null {
  const w = GRAY_W;
  const h = GRAY_H;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const s = Math.max(w / sw, h / sh);
  const dw = sw * s;
  const dh = sh * s;
  ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return g;
}

/** Skarphed og fingeraftryk for det, videoen viser lige nu. */
export function measure(video: HTMLVideoElement): { sharp: number; sig: string | null } {
  try {
    if (!video.videoWidth || video.readyState < 2) return { sharp: 0, sig: null };
    const g = grayOf(video, video.videoWidth, video.videoHeight);
    return g ? { sharp: sharpnessOf(g), sig: signature(g) } : { sharp: 0, sig: null };
  } catch {
    return { sharp: 0, sig: null };
  }
}

/** Fingeraftrykket af et gemt billede (fx et billede, varen har i forvejen). null, hvis billedet ikke kan læses. */
export async function signatureOfBlob(blob: Blob): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(blob);
    try {
      const g = grayOf(bmp, bmp.width, bmp.height);
      return g ? signature(g) : null;
    } finally {
      bmp.close();
    }
  } catch {
    return null;
  }
}

export async function takeCandidate(video: HTMLVideoElement): Promise<PhotoCandidate | null> {
  try {
    const { sharp, sig } = measure(video);
    const [full, small, raw] = await Promise.all([frameFromVideo(video, 1080, 1350, 0.82), wholeFrame(video, 640, 0.7), wholeFrame(video, 1920, 0.9)]);
    return full && small && raw ? { full, small, raw, sharp, sig } : null;
  } catch {
    return null;
  }
}

/**
 * Det færdige billede til varen (1080 × 1350). Med en boks fra Claude skæres hele billedet til, så varen står i midten
 * og fylder mere. Uden boks, eller hvis noget går galt: billedet skåret midt i, som før. Selve billedet ændres ikke.
 */
export async function centeredPhoto(c: Pick<PhotoCandidate, "full" | "raw">, box: Box | null): Promise<Blob> {
  if (!box) return c.full;
  try {
    const bmp = await createImageBitmap(c.raw);
    try {
      return await cropTo(bmp, cropAround(box, bmp.width, bmp.height), 1080, 1350, 0.85);
    } finally {
      bmp.close();
    }
  } catch {
    return c.full;
  }
}

/**
 * Telefonens eget valg, når Claude ikke er sat op eller ikke svarer: det skarpeste billede.
 * Det første billede tages lige efter "Vis", hvor sælgeren tit kigger på skærmen, så det tæller lidt mindre.
 */
export function localPick(c: PhotoCandidate[]) {
  let best = 0;
  let score = -1;
  c.forEach((p, i) => {
    const s = p.sharp * (i === 0 && c.length > 2 ? 0.7 : 1);
    if (s > score) {
      score = s;
      best = i;
    }
  });
  return best;
}

export function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}
