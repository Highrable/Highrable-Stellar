import { Button } from "@repo/ui/components/ui/button";
import React from "react";

export interface OfferVersion {
  version: number;
  status: "proposed" | "superseded" | "declined" | "accepted";
  scope: string;
  deliverables: string;
  amount: string;
  assetSymbol: string;
  assetContractId: string;
  deadlineUtc: string;
  reviewWindowHours: number;
}

export type OfferPanelState =
  | { kind: "loading" }
  | { kind: "error"; onRetry: () => void }
  | { kind: "ready"; versions: readonly OfferVersion[] };

function VersionTerms({ offer }: { offer: OfferVersion }) {
  const terms = [
    ["Scope", offer.scope],
    ["Deliverables", offer.deliverables],
    ["Amount", offer.amount + " " + offer.assetSymbol],
    ["Asset contract", offer.assetContractId],
    ["Delivery deadline (UTC)", offer.deadlineUtc],
    ["Review window", offer.reviewWindowHours + " hours"],
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {terms.map(([label, value]) => (
        <div key={label}>
          <dt className="text-body-sm text-ink-2">{label}</dt>
          <dd className="wrap-anywhere whitespace-pre-wrap">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ServiceOfferPanel({ state }: { state: OfferPanelState }) {
  const versions =
    state.kind === "ready" ? [...state.versions].sort((a, b) => b.version - a.version) : [];
  const [current, ...history] = versions;
  return (
    <section
      aria-label="Private offer"
      className="grid gap-4 rounded-hr-lg border border-line bg-surface p-5"
    >
      <h2 className="font-semibold">Private offer</h2>
      {state.kind === "loading" && <p role="status">Loading offer terms…</p>}
      {state.kind === "error" && (
        <div role="alert">
          Offer terms could not be loaded.{" "}
          <Button onClick={state.onRetry} type="button">
            Retry offer
          </Button>
        </div>
      )}
      {state.kind === "ready" && !current && <p role="status">No offer yet.</p>}
      {current && (
        <>
          <h3>
            Current version {current.version} · <span className="capitalize">{current.status}</span>
          </h3>
          <VersionTerms offer={current} />
          {history.length > 0 && <h3>Version history</h3>}
          {history.map((offer) => (
            <details key={offer.version}>
              <summary className="cursor-pointer">
                Version {offer.version} · <span className="capitalize">{offer.status}</span>
              </summary>
              <VersionTerms offer={offer} />
            </details>
          ))}
        </>
      )}
    </section>
  );
}
