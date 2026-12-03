"use client";

import { useEffect, useState } from "react";

/**
 * Forskellen mellem serverens ur og telefonens ur i millisekunder (læg den til Date.now()).
 * Første gæt er tidspunktet, siden blev lavet på serveren. Det kan være gammelt, hvis browseren viser en side,
 * den havde liggende, og så viser nedtællingerne for lang tid (fx 60 sekunder på et budsalg på 30).
 * Derfor spørger vi serveren, når siden åbner, når man vender tilbage til fanen, og hvert femte minut.
 */
export function useServerOffset(serverNow: number) {
  const [offset, setOffset] = useState(() => serverNow - Date.now());
  useEffect(() => {
    let alive = true;
    async function sync() {
      try {
        const t0 = Date.now();
        const r = await fetch("/api/tid", { cache: "no-store" });
        const t1 = Date.now();
        const j = (await r.json()) as { now?: unknown };
        // Et langsomt svar er for upræcist til at stille uret efter.
        if (!alive || !r.ok || typeof j.now !== "number" || t1 - t0 > 4000) return;
        setOffset(j.now + (t1 - t0) / 2 - t1);
      } catch {
        // Uden net beholder vi det ur, vi har.
      }
    }
    void sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    const t = setInterval(() => void sync(), 5 * 60_000);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(t);
    };
  }, []);
  return offset;
}
