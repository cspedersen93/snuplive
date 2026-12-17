"use client";

import Link from "next/link";
import { useShell } from "@/components/shell/ShellContext";

/** Forsidens to knapper under overskriften, mens åbningen er i gang: bliv sælger, og opret en konto (ikke, når man er logget ind). */
export default function HomeCtas() {
  const { signedIn } = useShell();
  return (
    <div className="feed-ctas">
      <Link className="btn btn-red" href="/saelg">Bliv sælger</Link>
      {signedIn ? null : <Link className="btn btn-line" href="/opret">Opret gratis konto</Link>}
    </div>
  );
}
