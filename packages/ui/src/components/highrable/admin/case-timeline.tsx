/**
 * CaseTimeline: everything that happened in a dispute, oldest first: opened,
 * evidence added, responses, internal notes, status changes, Stellar actions.
 * Each event has an icon dot, one line of who did what, and when. Internal
 * notes get a warning dot and "Only Admins See This"; Stellar actions get an
 * info dot and a "View Transaction" link. Long text (a response, a note)
 * sits in a grey block under the line. Without `showInternal` it is the
 * participant's timeline.
 */

import { Check, FileText, Link2, Lock, MessageSquare, Flag, CircleDot } from "lucide-react";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export type TTimelineEventType =
  | "opened"
  | "evidence"
  | "response"
  | "note"
  | "status"
  | "chain"
  | "resolved";

export interface ITimelineEvent {
  readonly id: string;
  readonly type: TTimelineEventType;
  /** One line: "<strong>Maya Reyes</strong> added 3 files as evidence." */
  readonly text: ReactNode;
  readonly time: ReactNode;
  /** ISO time for the <time> element. */
  readonly dateTime?: string;
  readonly body?: ReactNode;
  readonly link?: { readonly href: string; readonly label?: string };
}

const ICON: Record<TTimelineEventType, LucideIcon> = {
  opened: Flag,
  evidence: FileText,
  response: MessageSquare,
  note: Lock,
  status: CircleDot,
  chain: Link2,
  resolved: Check,
};

const DOT: Partial<Record<TTimelineEventType, string>> = {
  note: "border-warning-line bg-warning-soft text-warning-text",
  chain: "border-info-line bg-info-soft text-info-text",
  resolved: "border-success-line bg-success-soft text-success-text",
};

export function CaseTimeline({
  events,
  showInternal = false,
  className,
}: {
  readonly events: readonly ITimelineEvent[];
  readonly showInternal?: boolean;
  readonly className?: string;
}) {
  const shown = showInternal ? events : events.filter((event) => event.type !== "note");
  return (
    <ol className={cn("m-0 list-none p-0", className)}>
      {shown.map((event, index) => {
        const Icon = ICON[event.type];
        const last = index === shown.length - 1;
        return (
          <li key={event.id} className="relative grid grid-cols-[28px_1fr] gap-3 pb-5 last:pb-0">
            {last ? null : (
              <span
                aria-hidden="true"
                className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-line"
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "grid size-7 place-items-center rounded-full border border-line bg-surface-sunken text-ink-2",
                DOT[event.type],
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0">
              {event.type === "note" ? (
                <div className="inline-flex items-center gap-1.5 text-caption font-medium text-warning-text">
                  Only Admins See This
                </div>
              ) : null}
              <div className="text-body-sm text-ink">
                {event.text}
                {event.link ? (
                  <>
                    {" "}
                    <a
                      href={event.link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-accent-text underline underline-offset-3"
                    >
                      {event.link.label ?? "View Transaction"}
                    </a>
                  </>
                ) : null}
              </div>
              {event.body ? (
                <div className="mt-1.5 rounded-hr-md bg-surface-sunken px-3 py-2 text-body-sm whitespace-pre-wrap text-ink-2">
                  {event.body}
                </div>
              ) : null}
              <time dateTime={event.dateTime} className="block text-caption text-ink-3">
                {event.time}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
