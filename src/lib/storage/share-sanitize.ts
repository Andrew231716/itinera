import type { TripDraft } from "@/lib/types/trip";

/**
 * Cosa vede davvero chi apre un link di condivisione.
 * Il viaggio condiviso contiene partenza, tappe, arrivo, data, preferenze
 * ed esclusioni (serve per farne una copia), ma non le note personali
 * delle tappe/esclusioni né i costi: quelli restano solo a chi condivide.
 */
export function sanitizeSharedTrip(trip: TripDraft): TripDraft {
  const copy = structuredClone(trip);
  delete copy.costs;
  for (const stop of copy.stops) delete stop.notes;
  for (const exclusion of copy.exclusions) delete exclusion.notes;
  return copy;
}

export const SHARE_EXPLANATION =
  "Chi apre il link vede, in sola lettura: titolo del viaggio, partenza, tappe e arrivo, data di partenza, preferenze ed esclusioni. Non vede le tue note personali né i costi, e non può modificare il tuo viaggio (può solo farne una copia sua). Chiunque abbia il link può aprirlo: invialo solo a chi vuoi tu.";
