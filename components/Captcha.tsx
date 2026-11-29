"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * Tjek mod robotter på login (Cloudflare Turnstile). Slås til ved at lægge widgetens offentlige nøgle i
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY. Uden nøglen vises og hentes intet, og login virker som før.
 * Supabase tjekker svaret, når "CAPTCHA protection" er slået til dér. Slå det først til, når nøglen ligger i Vercel.
 * De fleste ser ingenting: feltet vises kun, hvis Cloudflare vil have et tryk.
 */
export const CAPTCHA_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

interface Turnstile {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id?: string): void;
  remove(id?: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
    __rlvCaptcha?: Promise<Turnstile | null>;
  }
}

function loadScript(): Promise<Turnstile | null> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (window.__rlvCaptcha) return window.__rlvCaptcha;
  window.__rlvCaptcha = new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve(window.turnstile ?? null);
    s.onerror = () => {
      window.__rlvCaptcha = undefined;
      resolve(null);
    };
    document.head.appendChild(s);
  });
  return window.__rlvCaptcha;
}

export interface CaptchaHandle {
  /** Svaret til Supabase. Venter kort, hvis tjekket ikke er færdigt. null = intet svar (fx blokeret af browseren). */
  token(waitMs?: number): Promise<string | null>;
  /** Et svar kan kun bruges én gang. Kald efter hvert forsøg. */
  reset(): void;
}

const Captcha = forwardRef<CaptchaHandle>(function Captcha(_, ref) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const tok = useRef<string | null>(null);
  const waiters = useRef<((t: string | null) => void)[]>([]);

  useEffect(() => {
    if (!CAPTCHA_KEY) return;
    let gone = false;
    const settle = (t: string | null) => {
      tok.current = t;
      if (t) waiters.current.splice(0).forEach((w) => w(t));
    };
    loadScript().then((ts) => {
      if (gone || !ts || !box.current) return;
      id.current = ts.render(box.current, {
        sitekey: CAPTCHA_KEY,
        theme: "dark",
        language: "da",
        size: "flexible",
        appearance: "interaction-only",
        callback: (t: string) => settle(t),
        "expired-callback": () => settle(null),
        "error-callback": () => settle(null),
      });
    });
    return () => {
      gone = true;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    token(waitMs = 6000) {
      if (!CAPTCHA_KEY) return Promise.resolve(null);
      if (tok.current) return Promise.resolve(tok.current);
      return new Promise((resolve) => {
        const done = (t: string | null) => {
          clearTimeout(timer);
          resolve(t);
        };
        const timer = setTimeout(() => {
          waiters.current = waiters.current.filter((w) => w !== done);
          resolve(tok.current);
        }, waitMs);
        waiters.current.push(done);
      });
    },
    reset() {
      tok.current = null;
      if (id.current && window.turnstile) window.turnstile.reset(id.current);
    },
  }));

  if (!CAPTCHA_KEY) return null;
  return <div ref={box} className="captcha" />;
});

export default Captcha;
