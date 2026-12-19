"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/toast";

export interface DeleteCheck {
  orders: number;
  open_orders: number;
  paying: number;
  open_issues: number;
  unpaid: number;
  debt: number;
  live: number;
}

/** Det, der står i vejen for at slette medlemmet lige nu (samme regler som databasen, 0049_slet_medlem.sql). */
export function deleteBlockers(c: DeleteCheck): string[] {
  const out: string[] = [];
  if (c.live) out.push("Medlemmet er live lige nu.");
  if (c.open_orders) out.push(`${c.open_orders} ${c.open_orders === 1 ? "ordre er" : "ordrer er"} ikke afsluttet og udbetalt.`);
  if (c.paying) out.push("En betaling er i gang. Prøv igen i morgen.");
  if (c.open_issues) out.push(`${c.open_issues} ${c.open_issues === 1 ? "sag er" : "sager er"} åben.`);
  if (c.unpaid) out.push(`${c.unpaid} køb venter på betaling.`);
  if (c.debt > 0) out.push(`Medlemmet skylder Relived ${c.debt} kr for returfragt.`);
  return out;
}

/**
 * Slet bruger (Backoffice → Medlemmer → medlemmet). Uden ordrer slettes medlemmet helt. Med ordrer lukkes kontoen,
 * og ordrerne bliver stående under et tilfældigt navn. Skal bekræftes ved at skrive SLET. Kan ikke fortrydes.
 */
export default function DeleteMember({ user, handle, check, locked }: { user: string; handle: string; check: DeleteCheck; locked: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const blockers = deleteBlockers(check);
  const keep = check.orders > 0;

  async function run() {
    setBusy(true);
    const r = await fetch("/api/admin/medlemmer/slet", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ user, confirm: word.trim().toUpperCase() }),
    });
    const j = (await r.json().catch(() => null)) as { error?: string; mode?: string } | null;
    setBusy(false);
    if (!r.ok) return toast(j?.error ?? "Det virkede ikke. Prøv igen.");
    if (j?.mode === "delete") {
      toast(`@${handle} er slettet.`);
      router.push("/admin/medlemmer");
    } else {
      toast(`Kontoen er lukket, og @${handle} er gjort anonym. Ordrerne står der stadig.`);
      setOpen(false);
      setWord("");
    }
    router.refresh();
  }

  if (locked) return <p className="fine" data-delete-member="locked">{locked}</p>;
  if (blockers.length) {
    return (
      <div data-delete-member="blocked">
        <p className="muted" style={{ fontSize: ".9375rem" }}>Medlemmet kan ikke slettes lige nu:</p>
        <ul className="muted" style={{ fontSize: ".9375rem", margin: "6px 0 0", paddingLeft: 20 }}>
          {blockers.map((b) => <li key={b}>{b}</li>)}
        </ul>
      </div>
    );
  }
  return (
    <div data-delete-member={keep ? "anonymise" : "delete"} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <p className="muted" style={{ fontSize: ".9375rem" }}>
        {keep ? (
          <>
            Medlemmet har {check.orders} {check.orders === 1 ? "ordre" : "ordrer"}, som skal gemmes. Kontoen bliver lukket: navn,
            e-mail, billeder, adresse, følgere, usolgte varer og shows uden ordrer fjernes, og medlemmet kan ikke logge ind igen.
            Ordrerne bliver stående under et tilfældigt navn.
          </>
        ) : (
          <>Medlemmet har ingen ordrer og bliver slettet helt: profil, shows, varer, følgere, nyhedsbrev og login.</>
        )}
      </p>
      {open ? (
        <div className="reset-box" role="group" aria-label="Bekræft sletning af medlemmet">
          <p className="muted" style={{ fontSize: ".9375rem" }}>
            Det kan ikke fortrydes. Skriv <b>SLET</b> for at {keep ? "lukke kontoen for" : "slette"} @{handle}.
          </p>
          <div className="reset-row">
            <label className="sr-only" htmlFor="delete-member-word">Skriv SLET</label>
            <input id="delete-member-word" value={word} onChange={(e) => setWord(e.target.value)} placeholder="SLET" autoComplete="off" />
            <button className="btn btn-red btn-sm" type="button" onClick={run} disabled={busy || word.trim().toUpperCase() !== "SLET"}>
              {busy ? "Sletter …" : keep ? "Luk kontoen nu" : "Slet nu"}
            </button>
            <button className="linkbtn" type="button" onClick={() => { setOpen(false); setWord(""); }}>Fortryd</button>
          </div>
        </div>
      ) : (
        <button className="btn btn-line btn-sm" type="button" onClick={() => setOpen(true)} style={{ alignSelf: "flex-start" }}>
          {keep ? "Luk kontoen og fjern oplysninger" : "Slet bruger"}
        </button>
      )}
    </div>
  );
}
