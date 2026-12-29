"use client";

import { Button } from "@repo/ui/components/ui/button";
import React, { useEffect, useRef, useState } from "react";

import { ServiceOfferProposal, type IServiceOfferProposalProps } from "./service-offer-proposal";

type TOfferStatus = NonNullable<IServiceOfferProposalProps["status"]>;

export interface IServiceOfferControlsProps extends Pick<
  IServiceOfferProposalProps,
  | "inquiryId"
  | "sessionToken"
  | "currentVersion"
  | "disabled"
  | "onSendingChange"
  | "onRejected"
  | "onProposed"
> {
  readonly status: TOfferStatus;
  /** False until the offer has been read once, when its next version is still unknown. */
  readonly isLoaded: boolean;
  /** The newest version Convex confirmed from this page, even if it hasn't been read back. */
  readonly confirmedVersion?: number;
}

function getActionLabel(status: TOfferStatus, hasOffer: boolean): string {
  if (!hasOffer) return "Create offer";
  return status === "offer_sent" ? "Revise offer" : "Send a new offer";
}

/**
 * The freelancer's way to open and send an offer. Render it only for the freelancer, and keep
 * it mounted through refreshes: the open draft and its operation IDs live below it.
 */
export function ServiceOfferControls({
  status,
  isLoaded,
  currentVersion,
  confirmedVersion = 0,
  disabled,
  ...proposal
}: IServiceOfferControlsProps) {
  const version = currentVersion?.versionNumber ?? 0;
  // The version and label the form was opened with; 0 means there was no offer.
  const [opened, setOpened] = useState<{ version: number; label: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpened = useRef(false);

  useEffect(() => {
    if (opened) headingRef.current?.focus();
    else if (wasOpened.current) buttonRef.current?.focus();
    wasOpened.current = opened !== null;
  }, [opened]);

  if (status === "accepted" || status === "closed") return null;

  const isSent = opened !== null && confirmedVersion > opened.version;
  const isReadBack = isSent && version >= confirmedVersion;
  // Once read back, "Offer Sent" stays only while that version still awaits the client.
  const showProposal =
    opened !== null && (!isReadBack || (status === "offer_sent" && version === confirmedVersion));
  const label = getActionLabel(status, currentVersion !== undefined);

  return (
    <div className="grid gap-4">
      {showProposal && (
        <section aria-label={opened.label} className="grid gap-4 border-t border-line pt-4">
          {!isSent && (
            <h3 ref={headingRef} tabIndex={-1} className="focus-visible:outline-none">
              {opened.label}
            </h3>
          )}
          <ServiceOfferProposal
            {...proposal}
            key={opened.version}
            status={status}
            currentVersion={currentVersion}
            disabled={disabled}
            onCancel={() => setOpened(null)}
          />
        </section>
      )}
      {isLoaded && (!opened || isReadBack) && (
        <Button
          ref={buttonRef}
          type="button"
          className="justify-self-start"
          disabled={disabled}
          onClick={() => setOpened({ version, label })}
        >
          {label}
        </Button>
      )}
    </div>
  );
}
