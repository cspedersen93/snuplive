"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Fuld skærm for videoen. Videoen lægges over hele siden (klassen "is-full" på .player), og hvor browseren kan,
 * bliver selve browseren også sat i fuld skærm, så adresselinjen forsvinder. Det er hele siden, der går i fuld skærm
 * (ikke kun videoen), så beskeder som "Du købte …" stadig kan ses.
 * På iPhone kan Safari ikke skjule sin egen adresselinje for andet end rene videoer; dér fylder videoen bare hele siden.
 */
export function useFullscreen() {
  const [full, setFull] = useState(false);
  const native = useRef(false);

  const exit = useCallback(() => {
    setFull(false);
    if (native.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    native.current = false;
  }, []);

  const enter = useCallback(() => {
    setFull(true);
    const el = document.documentElement;
    if (typeof el.requestFullscreen !== "function") return;
    el.requestFullscreen({ navigationUI: "hide" })
      .then(() => {
        native.current = true;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    root.classList.add("lv-full");
    // Forlader man browserens fulde skærm (Esc eller tilbage-knappen), bliver videoen lille igen.
    const onChange = () => {
      if (native.current && !document.fullscreenElement) {
        native.current = false;
        setFull(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") exit();
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      root.classList.remove("lv-full");
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
    };
  }, [full, exit]);

  // Forlader man siden, mens videoen er i fuld skærm, slipper browseren også fuld skærm.
  useEffect(
    () => () => {
      if (native.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    },
    [],
  );

  return { full, toggle: full ? exit : enter, exit };
}

export function FullscreenButton({ full, onClick }: { full: boolean; onClick: () => void }) {
  return (
    <button className="v-full" type="button" onClick={onClick} aria-pressed={full} aria-label={full ? "Luk fuld skærm" : "Fuld skærm"} title={full ? "Luk fuld skærm" : "Fuld skærm"}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
      </svg>
    </button>
  );
}
