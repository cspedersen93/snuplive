import { feeFreeDay, feeFreeState } from "@/lib/feeFree";
import { launched } from "@/lib/launch";

// Åbningen: Relived er åbnet og søger de første sælgere og købere. Bjælken øverst, forsidens overskrift og de to knapper
// (components/OpenBar.tsx og components/feed/HomeCtas.tsx) vises, så længe gratis-kampagnen er i gang
// (Backoffice → Indstillinger). Når kampagnen slutter eller bliver stoppet, er siden som før.

export interface Opening {
  /** Sidste dag med 0 kr i gebyr, som tekst: "31. januar 2027". */
  day: string;
}

export async function opening(): Promise<Opening | null> {
  if (!launched()) return null;
  const free = await feeFreeState();
  return free.active && free.until ? { day: feeFreeDay(free.until) } : null;
}
