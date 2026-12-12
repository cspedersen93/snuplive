"use client";

/** Skærer et billede til (center) og skalerer det ned, så det fylder lidt. Returnerer en JPEG. */
export async function resizeImage(file: Blob, width: number, height: number, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    return await drawCover(bitmap, bitmap.width, bitmap.height, width, height, quality);
  } finally {
    bitmap.close();
  }
}

/** Skalerer et billede ned, så den længste side højst er maxSide, uden at skære noget fra. Returnerer en JPEG. */
export async function fitImage(file: Blob, maxSide = 1600, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    return await drawCover(bitmap, bitmap.width, bitmap.height, w, h, quality);
  } finally {
    bitmap.close();
  }
}

/** Tager et stillbillede fra en video (fx sælgerens kamera). */
export async function frameFromVideo(video: HTMLVideoElement, width: number, height: number, quality = 0.75) {
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return null;
  return drawCover(video, video.videoWidth, video.videoHeight, width, height, quality);
}

/** Tager hele billedet fra en video uden at skære noget fra (den længste side højst maxSide). */
export async function wholeFrame(video: HTMLVideoElement, maxSide: number, quality = 0.85) {
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return null;
  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.max(1, Math.round(video.videoWidth * scale));
  const h = Math.max(1, Math.round(video.videoHeight * scale));
  return drawCover(video, video.videoWidth, video.videoHeight, w, h, quality);
}

/** Skærer et udsnit (i kildens pixel) ud af et billede eller en video og gemmer det i størrelsen width × height. */
export function cropTo(
  src: CanvasImageSource,
  rect: { x: number; y: number; w: number; h: number },
  width: number,
  height: number,
  quality = 0.85,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Billedet kunne ikke behandles."));
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, rect.x, rect.y, rect.w, rect.h, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Billedet kunne ikke gemmes."))), "image/jpeg", quality),
  );
}

function drawCover(
  src: CanvasImageSource,
  sw: number,
  sh: number,
  width: number,
  height: number,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Billedet kunne ikke behandles."));
  const scale = Math.max(width / sw, height / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(src, (width - dw) / 2, (height - dh) / 2, dw, dh);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Billedet kunne ikke gemmes."))), "image/jpeg", quality),
  );
}
