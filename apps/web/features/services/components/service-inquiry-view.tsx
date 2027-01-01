import { PageLoadingState } from "@/features/common/components/layout/page-loading-state";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { Button } from "@repo/ui/components/ui/button";
import { LockKeyhole, MessageCircle } from "lucide-react";
import React, { type ReactNode, useEffect, useRef } from "react";

import { ServiceInquiryCloseAction } from "./service-inquiry-close-action";
import { ServiceOfferPanel, type OfferPanelState } from "./service-offer-panel";

import type { TDecideServiceOffer } from "./service-offer-decision-actions";

const INQUIRY_STATUS = {
  open: { label: "Open", tone: "info" },
  offer_sent: { label: "Offer Sent", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
} as const;

// Only a verified participant result should supply the ready state.
export type TServiceInquiryState =
  | { readonly kind: "loading" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "error"; readonly onRetry: () => void }
  | {
      readonly kind: "ready";
      readonly role: "client" | "freelancer";
      readonly listingTitle: string;
      readonly status: keyof typeof INQUIRY_STATUS;
      readonly discussion: ReactNode;
      readonly onRefreshOffer?: () => void;
      readonly reviewRequired?: boolean;
      /** Disables "Refresh offer". */
      readonly refreshBlocked?: boolean;
      readonly offer?: OfferPanelState;
      /** Accepts or declines the current offer; offered only to the client. */
      readonly onDecideOffer?: TDecideServiceOffer;
      /** The freelancer's offer actions, shown inside the offer panel. */
      readonly offerControls?: ReactNode;
      /** Closes an open inquiry; resolves only after Convex confirms it. */
      readonly onClose?: () => Promise<void>;
      /** Disables "Close discussion". */
      readonly closeBlocked?: boolean;
    };

export function ServiceInquiryView({ state }: { readonly state: TServiceInquiryState }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStatus = useRef<string | null>(null);
  const currentStatus = state.kind === "ready" ? state.status : null;
  useEffect(() => {
    // The close trigger unmounts with its dialog, so give focus a stable home.
    if (previousStatus.current === "open" && currentStatus === "closed") {
      headingRef.current?.focus();
    }
    previousStatus.current = currentStatus;
  }, [currentStatus]);

  if (state.kind === "loading") return <PageLoadingState label="private discussion" />;

  if (state.kind === "unavailable") {
    return (
      <div role="status">
        <EmptyState
          size="page"
          icon={LockKeyhole}
          title="Discussion Unavailable"
          description="Check the link and make sure you’re using the right account."
        />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <Notice
        role="alert"
        tone="danger"
        title="We couldn’t load the discussion."
        action={
          <Button type="button" onClick={state.onRetry}>
            Try again
          </Button>
        }
      >
        Check your connection and try again.
      </Notice>
    );
  }

  const status = INQUIRY_STATUS[state.status];
  return (
    <article className="mx-auto grid max-w-4xl gap-5 text-ink">
      <header className="grid min-w-0 gap-3 rounded-hr-lg border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-body-sm text-ink-2">
            <LockKeyhole aria-hidden="true" className="size-4" />
            Private discussion
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={status.tone}>
              <span className="sr-only">Inquiry status </span>
              {status.label}
            </StatusBadge>
            {state.status === "open" && state.onClose ? (
              <ServiceInquiryCloseAction onClose={state.onClose} disabled={state.closeBlocked} />
            ) : null}
          </div>
        </div>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-page-title wrap-anywhere focus-visible:outline-none"
        >
          {state.listingTitle}
        </h1>
        <p className="text-body-sm text-ink-2">
          {state.role === "client" ? "You’re the client" : "You’re the freelancer"}
        </p>
      </header>
      {state.onRefreshOffer && (
        <Button type="button" disabled={state.refreshBlocked} onClick={state.onRefreshOffer}>
          Refresh offer
        </Button>
      )}
      {state.reviewRequired && (
        <p role="status">The offer changed. Review the latest terms before making a decision.</p>
      )}
      {state.offer && (
        <ServiceOfferPanel
          state={state.offer}
          controls={state.offerControls}
          onDecide={
            state.role === "client" && state.status === "offer_sent"
              ? state.onDecideOffer
              : undefined
          }
        />
      )}
      <section aria-label="Messages" className="min-w-0">
        {state.discussion ?? (
          <div role="status">
            <EmptyState
              icon={MessageCircle}
              title="No Messages Yet"
              description="Messages between you and the other participant will appear here."
            />
          </div>
        )}
      </section>
    </article>
  );
}
