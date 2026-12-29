"use client";

import {
  api,
  type TProposeServiceInquiryOfferArgs,
  type TProposeServiceInquiryOfferResult,
} from "@repo/convex-client";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { useMutation } from "convex/react";
import React, { useEffect, useRef, useState } from "react";

import { getServiceListingErrorCode, getServiceListingErrorMessage } from "../lib/listing-fields";
import { toServiceOfferProposalTerms, type TServiceOfferTerms } from "../lib/offer-terms";
import { ServiceOfferForm, type IServiceOfferFormProps } from "./service-offer-form";

type TProposalFailure = {
  readonly message: string;
  /** Sending again can't succeed, so the form is locked. */
  readonly isFinal: boolean;
};

const UNCONFIRMED_MESSAGE =
  "We couldn't confirm your offer was sent. Your terms are kept, and it's safe to send again.";

function toProposalFailure(error: unknown): TProposalFailure {
  switch (getServiceListingErrorCode(error)) {
    case "BAD_REQUEST":
      return {
        message: getServiceListingErrorMessage(error, "Check your terms and try again."),
        isFinal: false,
      };
    case "FORBIDDEN":
      return {
        message: "Reconnect the account you use for this inquiry, then try again.",
        isFinal: false,
      };
    case "NOT_FOUND":
      return { message: "This inquiry is no longer available.", isFinal: true };
    case "CONFLICT":
      return {
        message:
          "An offer was already sent for this inquiry. Reload the page to see the latest status.",
        isFinal: true,
      };
    default:
      return { message: UNCONFIRMED_MESSAGE, isFinal: false };
  }
}

function createProposalOperationId(inquiryId: string): string {
  const uniqueId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `propose_offer:${inquiryId}:${uniqueId}`;
}

export interface IServiceOfferProposalProps
  extends
    Pick<TProposeServiceInquiryOfferArgs, "inquiryId" | "sessionToken">,
    Pick<IServiceOfferFormProps, "initialValues" | "onCancel"> {
  /**
   * Called once after Convex confirms the offer. Refresh the inquiry here
   * instead of using the receipt's `status`: a replayed receipt always says
   * `offer_sent`, even if the inquiry has moved on.
   */
  readonly onProposed: (receipt: TProposeServiceInquiryOfferResult) => void;
}

/**
 * Sends the freelancer's first private offer. The parent must remount this when
 * the wallet, session or inquiry changes, as the inquiry page already does.
 */
export function ServiceOfferProposal({
  inquiryId,
  sessionToken,
  initialValues,
  onCancel,
  onProposed,
}: IServiceOfferProposalProps) {
  const propose = useMutation(api.service_inquiries.proposeServiceInquiryOffer);
  const [failure, setFailure] = useState<TProposalFailure | null>(null);
  const [isSent, setIsSent] = useState(false);
  // Serialized terms → operation ID. The backend replays a retry only when both match.
  const operationIdsRef = useRef(new Map<string, string>());
  const isMountedRef = useRef(false);
  const sentNoticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isSent) sentNoticeRef.current?.focus();
  }, [isSent]);

  function getOperationId(terms: TProposeServiceInquiryOfferArgs["terms"]): string {
    const key = JSON.stringify(terms);
    const existing = operationIdsRef.current.get(key);
    if (existing) return existing;
    const operationId = createProposalOperationId(inquiryId);
    operationIdsRef.current.set(key, operationId);
    return operationId;
  }

  async function handleSubmit(formTerms: TServiceOfferTerms) {
    const terms = toServiceOfferProposalTerms(formTerms);
    setFailure(null);

    let receipt: TProposeServiceInquiryOfferResult;
    try {
      receipt = await propose({
        inquiryId,
        sessionToken,
        operationId: getOperationId(terms),
        terms,
      });
    } catch (error) {
      setFailure(toProposalFailure(error));
      return;
    }

    if (!isMountedRef.current) return;
    setIsSent(true);
    // Outside the try: an error in the parent must not look like a failed send.
    onProposed(receipt);
  }

  if (isSent) {
    return (
      <Notice
        ref={sentNoticeRef}
        tabIndex={-1}
        tone="success"
        title="Offer Sent"
        className="focus:outline-none"
      >
        Your offer is saved in this inquiry for the client to review.
      </Notice>
    );
  }

  return (
    <ServiceOfferForm
      initialValues={initialValues}
      onSubmit={handleSubmit}
      submitError={failure?.message}
      disabled={failure?.isFinal}
      onCancel={onCancel}
    />
  );
}
