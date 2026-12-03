"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Chatten bliver ved de nyeste beskeder, indtil man selv ruller op for at læse de ældre.
 * Kommer der nye imens, bliver man, hvor man er, og `unread` bliver sand (knappen "Nye beskeder").
 */
export function useStickToBottom(lastKey: string | number | null) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(false);
  const [unread, setUnread] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (stick.current) el.scrollTop = el.scrollHeight;
    else if (lastKey !== null) setUnread(true);
  }, [lastKey]);

  // Skifter chatten størrelse (fx når den først bliver vist i fuld skærm), holder den sig stadig ved de nyeste.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
    stick.current = atEnd;
    setAway(!atEnd);
    if (atEnd) setUnread(false);
  }, []);

  const toEnd = useCallback(() => {
    const el = ref.current;
    stick.current = true;
    setAway(false);
    setUnread(false);
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  return { ref, onScroll, toEnd, away, unread };
}
