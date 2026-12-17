"use client";

import { useId, useState } from "react";

/**
 * En gruppe links i bunden af siden. På telefon er gruppen foldet sammen og åbnes med et tryk på overskriften,
 * så bunden ikke fylder halvanden skærm. På computer står linkene altid fremme (styres i CSS).
 */
export default function FootGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className={`foot-group${open ? " is-open" : ""}`}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
          {title}
          <span className="foot-pm" aria-hidden="true">{open ? "–" : "+"}</span>
        </button>
      </h2>
      <ul id={id}>{children}</ul>
    </div>
  );
}
