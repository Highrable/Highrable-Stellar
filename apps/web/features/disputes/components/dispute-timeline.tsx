"use client";

import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { AttachmentList } from "@/features/attachments/components";
import { api } from "@repo/convex-client";
import { useQuery } from "convex/react";
import React, { Component } from "react";

import type { TParticipantDisputeTimelineQueryResult } from "../types";
import type { TConvexId } from "@repo/convex-client";
import type { ReactNode } from "react";

import { formatDisputeDate, getDisputeStatusLabel } from "../lib";

type TTimelineEvent = TParticipantDisputeTimelineQueryResult[number];

const EVENT_LABELS = {
  dispute_opened: "Dispute Opened",
  evidence_added: "Evidence Added",
  on_chain_mark_started: "Marking on Stellar Started",
  on_chain_mark_succeeded: "Payment Hold Marked Disputed",
  on_chain_mark_failed: "Marking on Stellar Failed",
  status_changed: "Status Changed",
  client_response_added: "Client Response Added",
  freelancer_response_added: "Freelancer Response Added",
  moderator_note_added: "Reviewer Note Added",
  resolution_proposed: "Resolution Proposed",
  resolved_client: "Resolved for Client",
  resolved_freelancer: "Resolved for Freelancer",
  split_resolution: "Resolved with a Split",
  cancelled: "Dispute Cancelled",
} as const satisfies Record<TTimelineEvent["type"], string>;

const ACTOR_LABELS = {
  client: "Client",
  freelancer: "Freelancer",
  moderator: "Highrable Reviewer",
  system: "System",
} as const satisfies Record<TTimelineEvent["actorRole"], string>;

export function DisputeTimelineItem({ event }: { readonly event: TTimelineEvent }) {
  return (
    <li className="relative border-l border-line pb-5 pl-5 last:pb-0">
      <span
        className="border-bg absolute top-1.5 -left-[4.5px] h-2 w-2 rounded-full border-2 bg-ink-3"
        aria-hidden="true"
      />
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="m-0 text-body-sm font-semibold text-ink">{EVENT_LABELS[event.type]}</p>
          <p className="m-0 text-caption text-ink-3">{formatDisputeDate(event.createdAt)}</p>
        </div>
        <p className="mt-0.5 mb-0 text-caption break-all text-ink-2">
          {ACTOR_LABELS[event.actorRole]}
          {event.actorRole !== "system" ? ` · ${event.actorWallet}` : null}
        </p>
        <p className="mt-1.5 mb-0 text-body-sm whitespace-pre-wrap text-ink">{event.message}</p>
        {event.newStatus ? (
          <p className="mt-1.5 mb-0 text-body-sm text-ink-2">
            {event.oldStatus
              ? `Status: ${getDisputeStatusLabel(event.oldStatus)} → ${getDisputeStatusLabel(event.newStatus)}`
              : `Status: ${getDisputeStatusLabel(event.newStatus)}`}
          </p>
        ) : null}
        {event.transactionHash ? (
          <p className="mt-1.5 mb-0 font-mono text-caption break-all text-ink-2">
            tx:{" "}
            <a
              href={getTxExplorerUrl(event.transactionHash)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {event.transactionHash}
            </a>
          </p>
        ) : null}
        {event.attachments && event.attachments.length > 0 ? (
          <div className="mt-3">
            <AttachmentList attachments={event.attachments} readOnly />
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function DisputeTimeline({
  events,
  isLoading,
}: {
  readonly events: TParticipantDisputeTimelineQueryResult | undefined;
  readonly isLoading?: boolean;
}) {
  if (isLoading || events === undefined) {
    return (
      <p className="m-0 text-body-sm text-ink-2" role="status">
        Loading timeline…
      </p>
    );
  }

  if (events.length === 0) {
    return <p className="m-0 text-body-sm text-ink-2">No dispute timeline events yet.</p>;
  }

  return (
    <ol aria-label="Dispute evidence timeline">
      {events.map((event) => (
        <DisputeTimelineItem key={event._id} event={event} />
      ))}
    </ol>
  );
}

interface ITimelineErrorBoundaryProps {
  readonly children: (retryKey: number) => ReactNode;
}

interface ITimelineErrorBoundaryState {
  readonly hasError: boolean;
  readonly retryKey: number;
}

class TimelineErrorBoundary extends Component<
  ITimelineErrorBoundaryProps,
  ITimelineErrorBoundaryState
> {
  state: ITimelineErrorBoundaryState = { hasError: false, retryKey: 0 };

  static getDerivedStateFromError(): Partial<ITimelineErrorBoundaryState> {
    return { hasError: true };
  }

  private retry = () => {
    this.setState(({ retryKey }) => ({ hasError: false, retryKey: retryKey + 1 }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="rounded-hr-md border border-danger-line bg-danger-soft px-4 py-3 text-body-sm text-danger-text"
          role="alert"
        >
          <p className="m-0">Unable to load the dispute timeline.</p>
          <button type="button" className="mt-2 underline underline-offset-4" onClick={this.retry}>
            Retry Timeline
          </button>
        </div>
      );
    }

    return this.props.children(this.state.retryKey);
  }
}

function TimelineQuery({
  disputeId,
  viewerWallet,
}: {
  readonly disputeId: TConvexId<"disputes">;
  readonly viewerWallet: string;
}) {
  const events = useQuery(api.disputes.getDisputeTimeline, { disputeId, viewerWallet });
  return <DisputeTimeline events={events} />;
}

export function ParticipantDisputeTimeline({
  disputeId,
  viewerWallet,
}: {
  readonly disputeId: TConvexId<"disputes">;
  readonly viewerWallet: string;
}) {
  return (
    <TimelineErrorBoundary key={`${disputeId}:${viewerWallet}`}>
      {(retryKey) => (
        <TimelineQuery key={retryKey} disputeId={disputeId} viewerWallet={viewerWallet} />
      )}
    </TimelineErrorBoundary>
  );
}
