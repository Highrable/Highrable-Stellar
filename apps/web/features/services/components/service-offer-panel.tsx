import { Button } from "@repo/ui/components/ui/button";
import React, { type ReactNode, useEffect, useRef } from "react";

import {
  ServiceOfferDecisionActions,
  type TDecideServiceOffer,
} from "./service-offer-decision-actions";
import { type OfferVersion, VersionTerms } from "./service-offer-version-terms";

export type OfferPanelState =
  | { kind: "loading" }
  | { kind: "error"; onRetry: () => void }
  | { kind: "ready"; versions: readonly OfferVersion[] };

export function ServiceOfferPanel({
  state,
  onDecide,
  controls,
}: {
  state: OfferPanelState;
  /** Shows Accept and Decline on a proposed current version. */
  onDecide?: TDecideServiceOffer;
  /** Stays mounted in every panel state, so a draft survives loading and errors. */
  controls?: ReactNode;
}) {
  const versions =
    state.kind === "ready" ? [...state.versions].sort((a, b) => b.version - a.version) : [];
  const [current, ...history] = versions;
  const canDecide = current?.status === "proposed" && onDecide !== undefined;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const openedDecision = useRef(false);
  useEffect(() => {
    // A decision or revision removes the buttons and dialog that held focus. Move
    // focus to the heading, unless the client has already moved on elsewhere.
    if (!openedDecision.current || !headingRef.current) return;
    openedDecision.current = false;
    if (document.activeElement === document.body) headingRef.current.focus();
  }, [current?.version, current?.status, canDecide]);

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
          <h3 ref={headingRef} tabIndex={-1} className="focus-visible:outline-none">
            Current version {current.version} · <span className="capitalize">{current.status}</span>
          </h3>
          <VersionTerms offer={current} />
          {canDecide && (
            <ServiceOfferDecisionActions
              key={current.version}
              offer={current}
              onDecide={onDecide}
              onOpen={() => {
                openedDecision.current = true;
              }}
            />
          )}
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
      {controls}
    </section>
  );
}
