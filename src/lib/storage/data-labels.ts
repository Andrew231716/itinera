/**
 * Etichette in parole semplici su dove vivono i dati di Itinera.
 * Devono dire la verità: il cloud è senza account (sessione anonima
 * legata a questo telefono), quindi non è un recupero garantito.
 */

export const LOCAL_ONLY_LABEL = "Solo questo telefono";
export const CLOUD_NO_ACCOUNT_LABEL = "Cloud senza account";

export const LOCAL_ONLY_EXPLANATION =
  "Viaggi offline, cronologia, posti preferiti e giri restano solo su questo telefono. Se cancelli i dati del sito o cambi telefono, senza una copia di sicurezza si perdono.";

export const CLOUD_NO_ACCOUNT_EXPLANATION =
  "I viaggi salvati si sincronizzano anche nel cloud, ma senza account: il cloud è legato a questo telefono. Se perdi il telefono o cancelli i dati del sito, il cloud non ti ritrova: la copia di sicurezza resta importante.";

export const CLOUD_OFF_EXPLANATION =
  "Il cloud non è attivo: tutto resta solo su questo telefono. La copia di sicurezza è l'unico modo per non perdere i dati.";

export type SaveDestination =
  | "local_only"
  | "local_and_cloud"
  | "local_cloud_pending"
  | "local_cloud_error";

export function saveDestinationMessage(destination: SaveDestination): string {
  switch (destination) {
    case "local_only":
      return "Salvato: solo su questo telefono.";
    case "local_and_cloud":
      return "Salvato su questo telefono e nel cloud senza account.";
    case "local_cloud_pending":
      return "Salvato su questo telefono. Cloud senza account in attesa: si aggiornerà appena possibile.";
    case "local_cloud_error":
      return "Salvato solo su questo telefono: il cloud senza account non ha risposto. Riprova più tardi da Salvati.";
  }
}
