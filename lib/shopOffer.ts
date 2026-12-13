import { endOfDay } from "@/lib/feeFree";

// Tilbuddet til butikker: virksomheder, der er oprettet som sælger med Virksomhed og CVR-nummer senest denne dag,
// sælger gratis, så længe de har deres konto (vilkårene, punkt 8). Datoen står kun her.
// Efter datoen forsvinder tilbuddet fra siderne af sig selv. Løftet i vilkårene bliver stående for dem, der nåede det.

/** Sidste dag, en butik kan komme med i tilbuddet (dansk tid). */
export const SHOP_OFFER_LAST_DAY = "2027-01-31";
/** Datoen, som den står på siden. */
export const SHOP_OFFER_DAY_TEXT = "31. januar 2027";

/** Kan en butik stadig nå at komme med? */
export function shopOfferOpen(now = Date.now()): boolean {
  const end = endOfDay(SHOP_OFFER_LAST_DAY);
  return end ? now <= Date.parse(end) : false;
}
