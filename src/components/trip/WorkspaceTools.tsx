"use client";
import { useEffect, useRef, useState } from "react";
import { Download, Upload, RefreshCw } from "lucide-react";
import { createBackup, restoreBackup } from "@/lib/storage/backup";
import {
  getTripRepository,
  syncPendingTrips,
  preserveSyncConflicts,
} from "@/lib/storage/trip-repository";
import { useSyncState } from "@/hooks/useSyncState";
import { useTripStore } from "@/lib/store/trip-store";
import { Button } from "@/components/ui/primitives";

const BACKUP_CONFIRMED_KEY = "itinera.backupConfirmedAt.v1";

export function WorkspaceTools() {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [lastConfirmed, setLastConfirmed] = useState<string | null>(null);
  const sync = useSyncState();

  useEffect(() => {
    setLastConfirmed(localStorage.getItem(BACKUP_CONFIRMED_KEY));
  }, []);

  async function exportBackup() {
    try {
      const fileName = `itinera-copia-sicurezza-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      const blob = new Blob([createBackup()], { type: "application/json" });
      const file = new File([blob], fileName, { type: "application/json" });
      // Su iPhone il foglio di condivisione permette "Salva su File"
      // (iCloud Drive o Sul mio iPhone): così sai dove finisce il file.
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: "Copia di sicurezza Itinera",
        });
        setMessage(
          "Foglio di condivisione chiuso. Se hai scelto «Salva su File», cerca il file nell’app File (iCloud Drive o Sul mio iPhone).",
        );
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage(
          "File scaricato: cercalo nella cartella Download (su iPhone: app File → Download).",
        );
      }
      setAwaitingConfirm(true);
    } catch (error) {
      // Condivisione annullata dall'utente: nessuna copia è stata salvata.
      if (error instanceof DOMException && error.name === "AbortError") {
        setMessage("Condivisione annullata: nessuna copia salvata.");
        return;
      }
      setMessage(
        "Esportazione non riuscita. Controlla lo spazio disponibile e riprova.",
      );
    }
  }

  function confirmFound(found: boolean) {
    setAwaitingConfirm(false);
    if (found) {
      const now = new Date().toISOString();
      localStorage.setItem(BACKUP_CONFIRMED_KEY, now);
      setLastConfirmed(now);
      setMessage(
        "Copia di sicurezza ritrovata e segnata come fatta. Tienila in File/iCloud: è la tua rete di sicurezza.",
      );
    } else {
      setMessage(
        "Copia non segnata come fatta. Riprova l'esportazione e scegli «Salva su File», poi cercala in File → iCloud Drive.",
      );
    }
  }

  async function restore(file: File) {
    setBusy(true);
    try {
      if (file.size > 10_000_000)
        throw new Error("Copia di sicurezza troppo grande (massimo 10 MB).");
      const count = restoreBackup(await file.text());
      // Import is local first and every imported trip is then queued for cloud sync.
      const repo = getTripRepository();
      for (const trip of await repo.list()) await repo.save(trip);
      await useTripStore.getState().refreshSavedTrips();
      useTripStore.getState().refreshTripHistory();
      window.dispatchEvent(new Event("itinera-library-changed"));
      setMessage(
        `${count} elementi importati. Viaggi, giri e preferiti aggiornati.`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ripristino non riuscito.",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <section
      className="workspace-card space-y-3 border-2 !border-[var(--brand)]"
      aria-label="Copia di sicurezza e sincronizzazione"
    >
      <div className="flex items-center justify-between gap-2"><h3 className="text-[19px] font-semibold">Copia di sicurezza</h3><span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[.78rem] font-semibold text-[var(--brand-soft-ink)]">Consigliata</span></div>
      <p className="text-sm text-[var(--ink-muted)]">
        Salva viaggi, giri, cronologia, posti preferiti e profili in un file
        personale. Su iPhone tocca «Salva la copia su File», poi «Salva
        su File» e scegli iCloud Drive: ritroverai il file nell’app File.
        È l’unico modo sicuro per non perdere i dati se cambi telefono o
        cancelli i dati del sito: non rimuovere mai l’app dalla schermata
        Home senza aver ritrovato questo file.
      </p>
      {lastConfirmed ? (
        <p className="text-sm text-[var(--ink-muted)]">
          Ultima copia ritrovata in File/iCloud:{" "}
          {new Date(lastConfirmed).toLocaleDateString("it-IT", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
          .
        </p>
      ) : (
        <p className="text-sm text-[var(--ink-muted)]">
          Nessuna copia di sicurezza ritrovata finora.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void exportBackup()}>
          <Download size={16} />
          Salva la copia su File
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload size={16} />
          {busy ? "Importazione…" : "Importa copia di sicurezza"}
        </Button>
        <Button
          variant="ghost"
          disabled={sync.running}
          onClick={() => void syncPendingTrips()}
        >
          <RefreshCw size={16} />
          Riprova cloud
        </Button>
      </div>
      {awaitingConfirm ? (
        <div className="rounded-xl bg-[var(--surface-2)] p-3 space-y-2">
          <p className="text-sm font-medium text-[var(--ink)]">
            Hai ritrovato il file in File o iCloud?
          </p>
          <p className="text-sm text-[var(--ink-muted)]">
            La copia conta come fatta solo se il file c’è davvero. Aprendo
            l’app File dovresti vederlo in iCloud Drive o in Download.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => confirmFound(true)}>
              Sì, ritrovato
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => confirmFound(false)}
            >
              Non ancora
            </Button>
          </div>
        </div>
      ) : null}
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void restore(file);
        }}
      />
      <p className="text-sm text-[var(--ink-muted)]">
        {sync.running
          ? "Sincronizzazione col cloud senza account in corso…"
          : sync.pending
            ? `${sync.pending} modifiche salvate solo su questo telefono, in attesa del cloud senza account.`
            : sync.error
              ? "Cloud senza account da verificare. I dati su questo telefono sono disponibili."
              : sync.lastSyncedAt
                ? "Cloud senza account aggiornato."
                : "I dati vengono conservati prima su questo telefono."}
      </p>
      {sync.error?.startsWith("Conflitto:") && (
        <Button
          variant="outline"
          disabled={sync.running}
          onClick={() => {
            setBusy(true);
            void preserveSyncConflicts()
              .then(async (copies) => {
                const store = useTripStore.getState();
                const copy = copies.get(store.trip.meta.id);
                if (copy) store.loadTrip(copy);
                await store.refreshSavedTrips();
                setMessage(
                  "Versione cloud e copia locale conservate in Salvati.",
                );
              })
              .catch((error) => setMessage(error.message))
              .finally(() => setBusy(false));
          }}
        >
          Conserva entrambe
        </Button>
      )}
      {sync.error && (
        <p className="text-sm text-[var(--ink-muted)]">{sync.error}</p>
      )}
      <p role="status" className="text-sm">
        {message}
      </p>
    </section>
  );
}
