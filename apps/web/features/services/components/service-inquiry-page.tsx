"use client";

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { ConversationThread } from "@/features/chat/components/conversation-thread";
import { SocialSession, useSocialSession } from "@/features/newsfeed/session";
import { api, type TGetServiceInquiryDetailArgs } from "@repo/convex-client";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { useAction } from "convex/react";
import { LockKeyhole } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";

import { getServiceListingErrorCode } from "../lib/listing-fields";
import { ServiceInquiryView, type TServiceInquiryState } from "./service-inquiry-view";

type Props = Pick<TGetServiceInquiryDetailArgs, "inquiryId">;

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
  const [state, setState] = useState<TServiceInquiryState>({ kind: "loading" });

  useEffect(() => {
    let current = true;
    function finish(state: TServiceInquiryState) {
      if (current) setState(state);
    }
    void getDetail({ inquiryId, sessionToken }).then(
      (detail) => {
        if (!detail) return finish({ kind: "unavailable" });
        finish({
          kind: "ready",
          ...detail,
          discussion: <ConversationThread parentType="service_inquiry" parentId={inquiryId} />,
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

  return <ServiceInquiryView state={state} />;
}
