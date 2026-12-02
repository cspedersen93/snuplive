"use client";

import Link from "next/link";
import { useShell } from "@/components/shell/ShellContext";

/** De to kort under forsidens overskrift, mens åbningen er i gang (lib/opening.ts): ét til sælgere og ét til købere. */
export default function OpenCards({ day }: { day: string }) {
  const { signedIn } = useShell();
  return (
    <div className="open-cards">
      <article className="open-card" aria-labelledby="h-open-saelger">
        <span className="label red">Til sælgere</span>
        <h2 className="open-h" id="h-open-saelger">Gå live som en af de første</h2>
        <p>Sælg dine brugte varer live på video. Det er gratis at sælge, og som en af de første er du med til at forme Relived.</p>
        <Link className="btn btn-red" href="/saelg">Bliv sælger</Link>
      </article>
      <article className="open-card" aria-labelledby="h-open-koeber">
        <span className="label brass">Til købere</span>
        <h2 className="open-h" id="h-open-koeber">Vær med fra første show</h2>
        <p>
          {signedIn ? "Du er klar, når de første sælgere går live." : "Opret en gratis konto, så er du klar, når de første sælgere går live."}{" "}
          Køberbeskyttelsen koster 0 kr til og med {day}.
        </p>
        {signedIn ? null : <Link className="btn btn-red" href="/opret">Opret gratis konto</Link>}
        <Link className="rail-link" href="/nyhedsbrev">Få en mail om de første shows</Link>
      </article>
    </div>
  );
}
