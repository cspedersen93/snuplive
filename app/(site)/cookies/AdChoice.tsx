"use client";

import { useEffect, useState } from "react";
import { AD_CONSENT_EVENT, AD_CONSENT_KEY, adConsent } from "@/lib/cookies";
import { toast } from "@/lib/toast";

/** Viser og ændrer svaret på, om Google må måle annoncer. Et nej sletter også Googles cookies fra relived.dk. */
export default function AdChoice() {
  const [answer, setAnswer] = useState<"ja" | "nej" | null | undefined>(undefined);
  useEffect(() => setAnswer(adConsent()), []);

  function choose(v: "ja" | "nej") {
    try {
      localStorage.setItem(AD_CONSENT_KEY, v);
    } catch {
      return toast("Din browser kan ikke gemme svaret. Så bliver der ikke målt noget.");
    }
    if (v === "nej") {
      for (const name of ["_gcl_au", "_gcl_aw", "_gcl_gs", "_gcl_dc"]) {
        for (const domain of ["", `; domain=${location.hostname}`, `; domain=.${location.hostname.replace(/^www\./, "")}`]) {
          document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
        }
      }
    }
    setAnswer(v);
    window.dispatchEvent(new Event(AD_CONSENT_EVENT));
    toast(v === "ja" ? "Tak. Google må måle vores annoncer på denne enhed." : "Dit nej er gemt. Der bliver ikke målt noget på denne enhed.");
  }

  return (
    <div className="ad-choice">
      <p className="fine" aria-live="polite">
        {answer === undefined ? "Henter dit svar …" : answer === "ja" ? "Dit svar på denne enhed: Ja." : answer === "nej" ? "Dit svar på denne enhed: Nej." : "Du har ikke svaret endnu på denne enhed. Der bliver ikke målt noget."}
      </p>
      <div className="row">
        <button className="btn btn-line btn-sm" type="button" onClick={() => choose("nej")} disabled={answer === "nej"}>
          Nej tak
        </button>
        <button className="btn btn-line btn-sm" type="button" onClick={() => choose("ja")} disabled={answer === "ja"}>
          Ja, det er i orden
        </button>
      </div>
    </div>
  );
}
