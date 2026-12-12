import Link from "next/link";
import { feeFreeDay, feeFreeState } from "@/lib/feeFree";

/**
 * Noten om gratis-kampagnen: "Altid gratis at sælge som privat. 0 kr i køberbeskyttelse til og med 9. maj 2027".
 * Vises kun, mens kampagnen er i gang (Backoffice → Indstillinger).
 */
export default async function FreeNote() {
  const free = await feeFreeState();
  if (!free.active || !free.until) return null;
  return (
    <p className="free-note">
      <span>Altid gratis at sælge som privat. 0 kr i køberbeskyttelse til og med {feeFreeDay(free.until)}.</span>
      <Link href="/saadan-virker-det#priser">Se vilkår</Link>
    </p>
  );
}
