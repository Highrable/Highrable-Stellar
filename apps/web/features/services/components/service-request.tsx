"use client";

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { SocialSession, useSocialSession } from "@/features/newsfeed/session";
import {
  api,
  type TRequestServiceListingArgs,
  type TRequestServiceListingResult,
} from "@repo/convex-client";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation } from "convex/react";
import Link from "next/link";
import React, { useRef, useState } from "react";

import { SERVICE_INQUIRY_ROUTE_AVAILABLE, getServiceInquiryHref } from "../lib/inquiry-route";
import { getServiceListingErrorCode, getServiceListingErrorMessage } from "../lib/listing-fields";

type Props = Pick<TRequestServiceListingArgs, "listingId">;
type RequestState =
  | { kind: "idle" | "pending" | "retry" }
  | { kind: "blocked"; message: string }
  | { kind: "confirmed"; inquiryId: TRequestServiceListingResult };

export function ServiceRequest({ listingId }: Props) {
  const { isConnected, walletAddress, walletType } = useHighrableWalletIdentity();
  if (!isConnected || !walletAddress) {
    return (
      <div className="grid gap-2">
        <p className="text-body-sm text-ink-2">Connect a wallet or passkey to start an inquiry.</p>
        <WalletConnectTrigger label="Request this service" />
      </div>
    );
  }

  // Remount on navigation or account changes so old promises only update the old instance.
  return (
    <SocialSession>
      <VerifiedRequest key={`${walletType}:${walletAddress}:${listingId}`} listingId={listingId} />
    </SocialSession>
  );
}

export interface IServiceRequestConfirmationProps {
  inquiryId: string;
  /** Builds the private discussion link; omit it to show the confirmation without a link. */
  getDiscussionHref?: (inquiryId: string) => string;
}

export function ServiceRequestConfirmation({
  inquiryId,
  getDiscussionHref,
}: IServiceRequestConfirmationProps) {
  return (
    <div className="grid gap-3">
      <div role="status" className="grid gap-1">
        <p className="text-card-title">Inquiry Open</p>
        <p className="text-body-sm text-ink-2">
          Inquiry ID <code>{inquiryId}</code>
        </p>
      </div>
      {getDiscussionHref && (
        <Button asChild>
          <Link href={getDiscussionHref(inquiryId)}>Open private discussion</Link>
        </Button>
      )}
    </div>
  );
}

function VerifiedRequest({ listingId }: Props) {
  const { token, status } = useSocialSession();
  if (!token) return <>{status ?? <p role="status">Verifying your account…</p>}</>;
  return <RequestAction listingId={listingId} sessionToken={token} />;
}

function RequestAction({ listingId, sessionToken }: Props & { sessionToken: string }) {
  const request = useMutation(api.service_listings.requestServiceListing);
  const [state, setState] = useState<RequestState>({ kind: "idle" });
  const submitting = useRef(false);

  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    setState({ kind: "pending" });
    try {
      const inquiryId = await request({ listingId, sessionToken });
      setState({ kind: "confirmed", inquiryId });
    } catch (error) {
      const code = getServiceListingErrorCode(error);
      if (code === "NOT_FOUND") {
        setState({ kind: "blocked", message: "This service is no longer available." });
      } else if (code === "FORBIDDEN" || code === "BAD_REQUEST") {
        setState({
          kind: "blocked",
          message: getServiceListingErrorMessage(error, "Reconnect your account to try again."),
        });
      } else {
        submitting.current = false;
        setState({ kind: "retry" });
      }
    }
  }

  if (state.kind === "confirmed") {
    return (
      <ServiceRequestConfirmation
        inquiryId={state.inquiryId}
        getDiscussionHref={SERVICE_INQUIRY_ROUTE_AVAILABLE ? getServiceInquiryHref : undefined}
      />
    );
  }
  if (state.kind === "blocked") return <p role="alert">{state.message}</p>;

  const pending = state.kind === "pending";
  return (
    <div className="grid gap-3">
      <p className="text-body-sm text-ink-2">
        Start an inquiry with the freelancer. No payment is taken.
      </p>
      {state.kind === "retry" && (
        <p role="alert">We couldn’t confirm your inquiry. You can safely try again.</p>
      )}
      <Button type="button" disabled={pending} onClick={submit} aria-live="polite">
        {pending
          ? "Sending request…"
          : state.kind === "retry"
            ? "Try again"
            : "Request this service"}
      </Button>
    </div>
  );
}
