"use client";

import Link from "next/link";
import { usePath } from "@/lib/usePath";

/** Her fylder bjælken for meget eller forstyrrer: i shows, studiet, backoffice, kurven, login og Min konto. */
const HIDE = /^\/(live\/[^/]+|studio|gaest|admin|kurv|login|opret|konto|auth)(\/|$)/;

export default function OpenBarView({ day }: { day: string }) {
  const path = usePath();
  if (HIDE.test(path)) return null;
  return (
    <div className="openbar" role="note" aria-label="Relived er åbnet">
      <div className="wrap">
        <strong className="openbar-chip">Vi er åbne</strong>
        <span className="openbar-long">
          Vær blandt de første sælgere og købere. 0 kr i gebyr til og med {day}.{" "}
          <Link href="/saadan-virker-det#priser">Se vilkår</Link>
        </span>
        {/* På mobil én linje: mærket og ét link, så bjælken ikke fylder to linjer. */}
        <Link className="openbar-short" href="/saelg">Bliv en af de første sælgere</Link>
        <span className="openbar-links">
          <Link href="/saelg">Bliv sælger</Link>
          <Link className="openbar-buyer" href="/opret">Opret konto</Link>
        </span>
      </div>
    </div>
  );
}
