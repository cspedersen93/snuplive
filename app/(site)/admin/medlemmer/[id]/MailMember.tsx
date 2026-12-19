"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";

const MAX_TEXT = 5000;

/**
 * Skriv til medlemmet (Backoffice → Medlemmer → medlemmet). Sender en almindelig mail fra Relived. Medlemmets svar
 * går til kontakt-adressen, og den, der sender, får en kopi. Skal bekræftes med et ekstra tryk, før den sendes.
 */
export default function MailMember({ user, name, email, replyTo }: { user: string; name: string; email: string; replyTo: string }) {
  const start = `Hej ${name}\n\n\n\nVenlig hilsen\nRelived`;
  const [subject, setSubject] = useState("");
  const [text, setText] = useState(start);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const ready = subject.trim().length > 0 && text.trim().length >= 10 && text.trim() !== start.trim();

  async function send() {
    setBusy(true);
    const r = await fetch("/api/admin/medlemmer/mail", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ user, subject, text }),
    });
    const j = (await r.json().catch(() => null)) as { error?: string; copy?: boolean } | null;
    setBusy(false);
    setSure(false);
    if (!r.ok) return toast(j?.error ?? "Mailen blev ikke sendt. Prøv igen.");
    toast(j?.copy ? `Mailen er sendt til ${email}. Du har fået en kopi.` : `Mailen er sendt til ${email}. Kopien til dig blev ikke sendt.`);
    setSubject("");
    setText(start);
  }

  return (
    <div data-mail-member style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p className="muted" style={{ fontSize: ".9375rem" }}>
        Mailen går til <b>{email}</b>. Svarer medlemmet, lander svaret på {replyTo}. Du får selv en kopi.
      </p>
      <div className="field">
        <label htmlFor="mail-member-subject">Emne</label>
        <input id="mail-member-subject" value={subject} onChange={(e) => { setSubject(e.target.value); setSure(false); }} maxLength={150} placeholder="Fx: Dit show i morgen" autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="mail-member-text">Besked</label>
        <textarea id="mail-member-text" value={text} onChange={(e) => { setText(e.target.value); setSure(false); }} maxLength={MAX_TEXT} rows={9} style={{ minHeight: 200 }} />
      </div>
      {sure ? (
        <div className="reset-box" role="group" aria-label="Bekræft, at mailen skal sendes">
          <p className="muted" style={{ fontSize: ".9375rem" }}>Send mailen til {email} nu? Den kan ikke trækkes tilbage.</p>
          <div className="reset-row">
            <button className="btn btn-ivory btn-sm" type="button" onClick={send} disabled={busy}>{busy ? "Sender …" : "Ja, send"}</button>
            <button className="linkbtn" type="button" onClick={() => setSure(false)} disabled={busy}>Fortryd</button>
          </div>
        </div>
      ) : (
        <button className="btn btn-line btn-sm" type="button" onClick={() => setSure(true)} disabled={!ready} style={{ alignSelf: "flex-start" }}>
          Send mail
        </button>
      )}
    </div>
  );
}
