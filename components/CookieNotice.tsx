"use client";

import Link from "next/link";
import { usePath } from "@/lib/usePath";
import { useEffect, useRef, useState } from "react";
import { AD_CONSENT_EVENT, AD_CONSENT_KEY, adConsent, GOOGLE_TAG_ID } from "@/lib/cookies";

// Sider med login, konto, køb, studie og backoffice får aldrig Googles tag (samme regel som statistikken over besøg).
const PRIVATE = /^\/(auth|login|opret|konto|kurv|admin|studio)(\/|$)/;

declare global {
  interface Window {
    dataLayer?: unknown[];
    __rlvTag?: boolean;
  }
}

/** Henter Googles tag. Kaldes kun, når den besøgende har sagt ja. */
function loadTag() {
  if (window.__rlvTag) return;
  window.__rlvTag = true;
  window.dataLayer = window.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  const gtag = function () { window.dataLayer!.push(arguments); } as (...a: unknown[]) => void;
  gtag("consent", "default", { ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted", analytics_storage: "denied" });
  gtag("js", new Date());
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GOOGLE_TAG_ID)}`;
  document.head.appendChild(s);
}

/**
 * Spørger, om Google må måle Reliveds annoncer. Ja og nej er lige lette at vælge, og intet tag og ingen af Googles
 * cookies bliver hentet, før der er sagt ja. Svaret kan ændres på /cookies. Siden virker ens ved ja og nej.
 */
export default function CookieNotice() {
  const path = usePath();
  const [answer, setAnswer] = useState<"ja" | "nej" | null | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const read = () => setAnswer(adConsent());
    read();
    window.addEventListener(AD_CONSENT_EVENT, read);
    return () => window.removeEventListener(AD_CONSENT_EVENT, read);
  }, []);

  const isPrivate = PRIVATE.test(path ?? "");
  useEffect(() => {
    if (answer === "ja" && !isPrivate) loadTag();
  }, [answer, isPrivate]);

  // Automatiske browsere (test og robotter) bliver ikke spurgt, og det gør man heller ikke, hvis browseren ikke kan huske svaret.
  const [canAsk, setCanAsk] = useState(false);
  useEffect(() => {
    if (navigator.webdriver) return;
    try {
      localStorage.setItem("relived-prøve", "1");
      localStorage.removeItem("relived-prøve");
      setCanAsk(true);
    } catch {
      setCanAsk(false);
    }
  }, []);

  // Knappen "Hjælp" flyttes op over beskeden på telefonen, så de ikke ligger oven i hinanden.
  // På siderne, hvor man opretter sig eller logger ind, må beskeden ikke ligge oven på formularen. Der bliver spurgt på næste side.
  const hidden = !canAsk || answer !== null || path === "/klip" || path === "/cookies" || path === "/opret" || path === "/login";
  useEffect(() => {
    const root = document.documentElement;
    if (hidden || !box.current) {
      root.style.removeProperty("--cookie-h");
      return;
    }
    const set = () => root.style.setProperty("--cookie-h", `${(box.current?.offsetHeight ?? 0) + 12}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--cookie-h");
    };
  }, [hidden]);

  function choose(v: "ja" | "nej") {
    try {
      localStorage.setItem(AD_CONSENT_KEY, v);
    } catch {
      // Gemmes ikke. Beskeden forsvinder alligevel nu.
    }
    setAnswer(v);
  }

  if (hidden) return null;
  return (
    <div ref={box} className="cookie-note cookie-ask" role="region" aria-label="Cookies til måling af annoncer">
      <p>
        <b>Må Google måle vores annoncer?</b> Siger du ja, sætter Google cookies, så vi kan se, om en annonce virker. Siger du nej,
        virker siden helt som før. <Link href="/cookies">Læs mere</Link>
      </p>
      <div className="cookie-ask-btns">
        <button className="btn btn-ivory btn-sm" type="button" onClick={() => choose("nej")}>
          Nej tak
        </button>
        <button className="btn btn-ivory btn-sm" type="button" onClick={() => choose("ja")}>
          Ja, det er i orden
        </button>
      </div>
    </div>
  );
}
