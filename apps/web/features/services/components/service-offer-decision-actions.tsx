"use client";

import { Notice } from "@repo/ui/components/highrable/core/notice";
import { ConfirmDialog } from "@repo/ui/components/highrable/modals/confirm-dialog";
import { Button } from "@repo/ui/components/ui/button";
import React, { type MouseEvent, type RefObject, useEffect, useRef, useState } from "react";

import { type OfferVersion, VersionTerms } from "./service-offer-version-terms";

export type TServiceOfferDecision = {
  readonly version: number;
  readonly decision: "accepted" | "declined";
};

/** Resolves only after the decision is confirmed; rejects if it wasn't. */
export type TDecideServiceOffer = (decision: TServiceOfferDecision) => Promise<void>;

/**
 * Takes focus when the dialog opens, so the terms come before the buttons, and
 * hands it back when the dialog goes away. The shared Modal has no Radix
 * Trigger, so without this focus would fall to the page body.
 */
function DialogTerms({
  offer,
  openerRef,
}: {
  readonly offer: OfferVersion;
  readonly openerRef: RefObject<HTMLButtonElement | null>;
}) {
  const termsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = openerRef.current;
    termsRef.current?.focus();
    return () => opener?.focus();
  }, [openerRef]);

  return (
    // Focusable so that arrow keys scroll long terms.
    <div
      ref={termsRef}
      role="group"
      aria-label={`Version ${offer.version} terms`}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable terms need keyboard focus
      tabIndex={0}
      className="rounded-hr-md border border-line p-4 focus-visible:outline-2 focus-visible:outline-focus"
    >
      <VersionTerms offer={offer} className="sm:grid-cols-1" />
    </div>
  );
}

type Props = {
  readonly offer: OfferVersion;
  readonly onDecide: TDecideServiceOffer;
  /** Called when either dialog opens. */
  readonly onOpen?: () => void;
};

/** Key this by version, so a revision never swaps the terms inside an open dialog. */
export function ServiceOfferDecisionActions({ offer, onDecide, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  // Kept after closing so the dialog's text doesn't change during its exit animation.
  const [decision, setDecision] = useState<TServiceOfferDecision["decision"]>("accepted");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const failureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Disabling the confirm button while sending drops its focus.
    if (failed) failureRef.current?.focus();
  }, [failed]);

  function openDialog(
    event: MouseEvent<HTMLButtonElement>,
    next: TServiceOfferDecision["decision"],
  ) {
    openerRef.current = event.currentTarget;
    setDecision(next);
    setFailed(false);
    setOpen(true);
    onOpen?.();
  }

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailed(false);
    try {
      await onDecide({ version: offer.version, decision });
      setOpen(false);
    } catch {
      // Keep the dialog open so the confirm button becomes the retry.
      setFailed(true);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const copy =
    decision === "accepted"
      ? {
          title: `Accept Version ${offer.version} for ${offer.amount} ${offer.assetSymbol}?`,
          description:
            "You agree to these exact terms. No payment is made now. This can’t be undone.",
          confirmLabel: "Accept Offer",
          pendingLabel: "Accepting…",
          tone: "primary" as const,
        }
      : {
          title: `Decline Version ${offer.version}?`,
          description:
            "This version stays in the history, and the freelancer can send a new offer.",
          confirmLabel: "Decline Offer",
          pendingLabel: "Declining…",
          tone: "danger" as const,
        };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={(event) => openDialog(event, "accepted")}>
          Accept offer
        </Button>
        <Button type="button" variant="outline" onClick={(event) => openDialog(event, "declined")}>
          Decline offer
        </Button>
      </div>
      <ConfirmDialog
        {...copy}
        open={open}
        onOpenChange={setOpen}
        pending={pending}
        // Cancel can't stop a decision that is already being sent.
        locked={pending}
        onConfirm={() => void confirm()}
      >
        <DialogTerms offer={offer} openerRef={openerRef} />
        {failed ? (
          <Notice
            ref={failureRef}
            tabIndex={-1}
            role="alert"
            tone="danger"
            className="focus:outline-none"
          >
            We couldn’t confirm your decision. Check your connection and try again.
          </Notice>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
