"use client";

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { ConversationThread } from "@/features/chat/components/conversation-thread";
import { SocialSession, useSocialSession } from "@/features/newsfeed/session";
import { api, type TGetServiceInquiryDetailArgs } from "@repo/convex-client";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { useAction, useMutation } from "convex/react";
import { LockKeyhole } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";

import { getServiceListingErrorCode } from "../lib/listing-fields";
import { ServiceInquiryView, type TServiceInquiryState } from "./service-inquiry-view";
import { ServiceOfferControls } from "./service-offer-controls";
import { useInquiryOffer } from "./use-inquiry-offer";

type Props = Pick<TGetServiceInquiryDetailArgs, "inquiryId">;
type TReadyInquiry = Extract<TServiceInquiryState, { kind: "ready" }>;
// Detail fields only: the discussion and close handler are built at render from the status.
type TDetailState =
  | Exclude<TServiceInquiryState, { kind: "ready" }>
  | (Pick<TReadyInquiry, "role" | "listingTitle" | "status"> & { readonly kind: "ready" });

export function ServiceInquiryPage({ inquiryId }: Props) {
  const { isConnected, walletAddress, walletType } = useHighrableWalletIdentity();
  if (!isConnected || !walletAddress) {
    return (
      <EmptyState
        size="page"
        icon={LockKeyhole}
        title="Private Discussion"
        description="Connect the wallet or passkey you used for this inquiry."
        action={<WalletConnectTrigger />}
      />
    );
  }

  return (
    <SocialSession>
      <InquirySession key={`${walletType}:${walletAddress}:${inquiryId}`} inquiryId={inquiryId} />
    </SocialSession>
  );
}

function InquirySession({ inquiryId }: Props) {
  const { token, status } = useSocialSession();
  const [scope, setScope] = useState({ token, attempt: 0 });
  const retry = useCallback(() => {
    setScope((previous) => ({ ...previous, attempt: previous.attempt + 1 }));
  }, []);
  // Reset private state before paint without putting a session token in a React key.
  if (scope.token !== token) setScope({ token, attempt: scope.attempt + 1 });
  if (!token) return <>{status || <ServiceInquiryView state={{ kind: "loading" }} />}</>;
  return (
    <InquiryDetail key={scope.attempt} inquiryId={inquiryId} sessionToken={token} onRetry={retry} />
  );
}

function InquiryDetail({
  inquiryId,
  sessionToken,
  onRetry,
}: Props & { readonly sessionToken: string; readonly onRetry: () => void }) {
  const getDetail = useAction(api.service_inquiries.getServiceInquiryDetail);
  const closeInquiry = useMutation(api.service_inquiries.closeServiceInquiry);
  const [state, setState] = useState<TDetailState>({ kind: "loading" });

  const updateStatus = useCallback((status: TReadyInquiry["status"]) => {
    setState((previous) =>
      previous.kind === "ready" && previous.status !== status ? { ...previous, status } : previous,
    );
  }, []);
  const offer = useInquiryOffer(inquiryId, sessionToken, state.kind === "ready", updateStatus);

  const [sending, setSending] = useState(false);
  const [closing, setClosing] = useState(false);
  const [confirmedVersion, setConfirmedVersion] = useState(0);
  // A confirmed offer that hasn't been read back: the status shown here is out of date.
  const awaitingSync = confirmedVersion > (offer.currentVersion?.versionNumber ?? 0);

  useEffect(() => {
    let current = true;
    function finish(state: TDetailState) {
      if (current) setState(state);
    }
    void getDetail({ inquiryId, sessionToken }).then(
      (detail) => {
        if (!detail) return finish({ kind: "unavailable" });
        finish({
          kind: "ready",
          role: detail.role,
          listingTitle: detail.listingTitle,
          status: detail.status,
        });
      },
      (error: unknown) => {
        const code = getServiceListingErrorCode(error);
        finish(
          code === "FORBIDDEN" || code === "NOT_FOUND"
            ? { kind: "unavailable" }
            : { kind: "error", onRetry },
        );
      },
    );
    return () => {
      current = false;
    };
  }, [getDetail, inquiryId, sessionToken, onRetry]);

  // Status changes only from the confirmed result: no optimistic update. Errors reach the
  // close action. Wallet, route and session changes remount this component, so a late
  // result from an earlier scope only updates the unmounted instance.
  const close = useCallback(async () => {
    setClosing(true);
    try {
      const result = await closeInquiry({ inquiryId, sessionToken });
      setState((previous) =>
        previous.kind === "ready" ? { ...previous, status: result.status } : previous,
      );
      await offer.refresh();
    } finally {
      setClosing(false);
    }
  }, [offer.refresh, closeInquiry, inquiryId, sessionToken]);

  if (state.kind !== "ready") return <ServiceInquiryView state={state} />;
  return (
    <ServiceInquiryView
      state={{
        ...state,
        discussion: (
          <ConversationThread
            parentType="service_inquiry"
            parentId={inquiryId}
            readOnly={state.status === "closed"}
          />
        ),
        offer: offer.panel,
        reviewRequired: offer.reviewRequired,
        onDecideOffer: offer.onDecide,
        offerControls:
          state.role === "freelancer" ? (
            <ServiceOfferControls
              inquiryId={inquiryId}
              sessionToken={sessionToken}
              status={state.status}
              isLoaded={offer.isLoaded}
              currentVersion={offer.currentVersion}
              confirmedVersion={confirmedVersion}
              disabled={closing}
              onSendingChange={setSending}
              onRejected={() => void offer.refresh()}
              onProposed={({ versionNumber }) => {
                // Only the version: a replayed receipt's status can be out of date.
                setConfirmedVersion(versionNumber);
                void offer.refresh();
              }}
            />
          ) : undefined,
        onRefreshOffer: offer.refresh,
        refreshBlocked: sending,
        onClose: close,
        closeBlocked: sending || awaitingSync,
      }}
    />
  );
}
