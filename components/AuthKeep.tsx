"use client";

import { useEffect } from "react";
import { hasSupabase } from "@/lib/env";
import { getSupabase } from "@/lib/supabase/client";

/**
 * Holder brugeren logget ind på enheden. Når browseren selv har skrevet login-cookies (login med kode, eller login fornyet
 * i en åben fane), beder vi serveren om at sætte dem igen, fordi Safari ellers sletter dem efter 7 dage (app/auth/keep/route.ts).
 */
export default function AuthKeep() {
  useEffect(() => {
    if (!hasSupabase) return;
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "TOKEN_REFRESHED") return;
      void fetch("/auth/keep", { method: "POST", credentials: "same-origin", keepalive: true }).catch(() => {});
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return null;
}
