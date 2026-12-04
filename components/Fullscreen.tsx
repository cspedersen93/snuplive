"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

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

const SMALL = "(max-width:820px)";
function useSmallScreen() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(SMALL);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(SMALL).matches,
    () => false,
  );
}

/**
 * Seersiden: på telefon fylder videoen hele skærmen fra start, mens showet er live ("auto"). Krydset gør den lille ("min"),
 * og fuldskærmsknappen gør den stor igen ("full"). På computer er den lille, indtil man trykker på knappen.
 * At "auto" er fuld skærm på telefon, styres af CSS (.vstage.is-live:not(.is-min)), så siden ikke hopper, når den åbner.
 */
export function useStage(live: boolean) {
  const [mode, setMode] = useState<"auto" | "full" | "min">("auto");
  const small = useSmallScreen();
  const native = useRef(false);
  const full = live && (mode === "full" || (mode === "auto" && small));

  const leaveNative = useCallback(() => {
    if (native.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    native.current = false;
  }, []);

  const toggle = useCallback(() => {
    if (full) {
      setMode("min");
      leaveNative();
      return;
    }
    setMode("full");
    const el = document.documentElement;
    if (typeof el.requestFullscreen !== "function") return;
    el.requestFullscreen({ navigationUI: "hide" })
      .then(() => {
        native.current = true;
      })
      .catch(() => {});
  }, [full, leaveNative]);

  // Når showet slutter, er siden almindelig igen.
  useEffect(() => {
    if (live) return;
    setMode("auto");
    leaveNative();
  }, [live, leaveNative]);

  useEffect(() => {
    if (!full) return;
    const onChange = () => {
      if (native.current && !document.fullscreenElement) {
        native.current = false;
        setMode("min");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMode("min");
      leaveNative();
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
    };
  }, [full, leaveNative]);

  useEffect(() => leaveNative, [leaveNative]);

  const cls = `vstage${live ? " is-live" : ""}${live && mode === "full" ? " is-full" : ""}${mode === "min" ? " is-min" : ""}`;
  return { full, toggle, cls };
}

export function FullscreenButton({ full, onClick, close = false }: { full: boolean; onClick: () => void; close?: boolean }) {
  const label = full ? (close ? "Luk fuld skærm og se hele siden" : "Luk fuld skærm") : "Fuld skærm";
  return (
    <button className="v-full" type="button" onClick={onClick} aria-pressed={full} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        {full && close ? (
          <path d="M6 6l12 12M18 6 6 18" />
        ) : full ? (
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        ) : (
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        )}
      </svg>
    </button>
  );
}
