"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Et panel, der glider op fra bunden af videoen (varerne i showet, sælgeren, maks-bud),
 * så seeren kan slå noget op uden at forlade videoen. Lukkes med krydset, et tryk udenfor eller Esc.
 */
export default function VideoSheet({ title, onClose, children, tall = false }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Esc lukker panelet, ikke fuld skærm.
      e.stopImmediatePropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
  }, [onClose]);
  return (
    <>
      <div className="v-sheet-bg" onClick={onClose} aria-hidden="true" />
      <div className={tall ? "v-sheet tall" : "v-sheet"} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="v-sheet-head">
          <h2>{title}</h2>
          <button className="v-sheet-x" type="button" onClick={onClose} aria-label="Luk">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="v-sheet-body">{children}</div>
      </div>
    </>
  );
}
