"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/primitives";

type Service = {
  id: string;
  label: string;
  status: "ready" | "missing" | "partial" | "optional";
  message: string;
};

type HealthPayload = {
  ok: boolean;
  isLiveCapable: boolean;
  readiness?: { services: Service[] };
};

const STATUS_LABEL: Record<Service["status"], string> = {
  ready: "Funziona",
  missing: "Non attivo",
  partial: "Da verificare",
  optional: "Facoltativo",
};

export function SetupPanel() {
  const [data, setData] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCheck, setLastCheck] = useState<string | null>(null);

  async function load(probe = false) {
    setError(null);
    if (probe) setChecking(true);
    else setLoading(true);
    try {
      const res = await fetch(`/api/health${probe ? "?probe=1" : ""}`);
      const json = (await res.json()) as HealthPayload;
      setData(json);
      setLastCheck(
        new Date().toLocaleTimeString("it-IT", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    } catch {
      setError("Non riesco a controllare i servizi adesso. Riprova tra poco.");
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }

  useEffect(() => {
    void load(false);
  }, []);

  const services = data?.readiness?.services ?? [];

  return (
    <div className="space-y-3 pt-2">
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Controllo in corso…
        </p>
      ) : null}
      {error ? (
        <p className="rounded-2xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      <ul className="divide-y divide-[var(--line)]">
        {services.map((service) => (
          <li key={service.id} className="flex items-start gap-3 py-3">
            <span
              aria-hidden
              className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${
                service.status === "ready"
                  ? "bg-[var(--ok)]"
                  : service.status === "optional"
                    ? "bg-[var(--ink-faint)]"
                    : "bg-[var(--accent)]"
              }`}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-[var(--ink)]">
                {service.label}
              </span>
              <span className="block text-sm text-[var(--ink-muted)]">
                {service.message}
              </span>
            </span>
            <span className="shrink-0 text-sm font-medium text-[var(--ink-muted)]">
              {STATUS_LABEL[service.status]}
            </span>
          </li>
        ))}
      </ul>
      {lastCheck ? (
        <p role="status" className="text-sm text-[var(--ink-muted)]">
          Ultimo controllo: oggi alle {lastCheck}
          {data?.isLiveCapable ? " — mappa e percorsi funzionano." : "."}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="min-h-[50px] w-full"
        disabled={checking}
        onClick={() => void load(true)}
      >
        {checking ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="h-4 w-4" />
        )}
        {checking ? "Controllo in corso…" : "Controlla di nuovo"}
      </Button>
    </div>
  );
}
