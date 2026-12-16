"use client";

/**
 * EventCard: an event in a group, on a page, or in the feed (a portfolio
 * review, a Stellar workshop, a meetup). Date block on the left (short month
 * over a large day, accent-soft). Title, then one line for when (local time
 * with time zone) and one for where. Guests as an AvatarStack. RSVP is a
 * three-way SegmentedControl (Going, Interested, Can't Go): a choice, not a
 * main action, so no gradient. Paid events, if added, use MoneySummary and
 * ConfirmDialog like any other payment.
 */

import { MapPin } from "lucide-react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { SegmentedControl } from "../forms/segmented-control";
import { AvatarStack } from "./avatar";

export type TRsvp = "going" | "interested" | "not-going";

const RSVP_OPTIONS = [
  { value: "going", label: "Going" },
  { value: "interested", label: "Interested" },
  { value: "not-going", label: "Can't Go" },
] as const;

interface IEventCardProps {
  readonly title: ReactNode;
  readonly startsAt: Date;
  /**
   * IANA zone for the date block and the default "when" line. Pass the
   * viewer's zone so server and browser render the same text.
   */
  readonly timeZone?: string;
  /** Override the default when line, e.g. "Thursday, 7:00 to 8:30 PM (GMT+8)". */
  readonly when?: ReactNode;
  readonly location: ReactNode;
  readonly guests?: readonly { readonly name: string; readonly src?: string | null }[];
  readonly goingCount?: number;
  readonly rsvp?: TRsvp | null;
  /** Omit to hide the RSVP control (past events, signed-out visitors). */
  readonly onRsvp?: (value: TRsvp) => void;
  readonly className?: string;
}

export function EventCard({
  title,
  startsAt,
  timeZone,
  when,
  location,
  guests = [],
  goingCount,
  rsvp,
  onRsvp,
  className,
}: IEventCardProps) {
  const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone }).format(startsAt);
  const day = new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone }).format(startsAt);
  const whenLine =
    when ??
    new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(startsAt);

  return (
    <article
      className={cn(
        "grid grid-cols-[64px_1fr] gap-4 rounded-hr-xl border border-line bg-surface p-5 shadow-tactile",
        className,
      )}
    >
      <time
        dateTime={startsAt.toISOString()}
        className="grid h-[72px] content-center justify-items-center rounded-hr-lg border border-accent-line bg-accent-soft text-accent-text"
      >
        <span className="text-[13px] leading-4 font-semibold">{month}</span>
        <span className="text-[28px] leading-8 font-bold text-ink tabular-nums">{day}</span>
      </time>
      <div className="min-w-0">
        <h3 className="m-0 text-card-title text-ink">{title}</h3>
        <div className="text-body-sm text-ink-2">{whenLine}</div>
        <div className="flex items-center gap-1.5 text-body-sm text-ink-2">
          <MapPin className="size-4 flex-none" aria-hidden="true" />
          <span className="min-w-0">{location}</span>
        </div>
        {guests.length > 0 || goingCount ? (
          <AvatarStack people={guests} total={goingCount} noun="going" className="mt-3" />
        ) : null}
        {onRsvp ? (
          <SegmentedControl
            label="Your answer"
            options={RSVP_OPTIONS}
            value={rsvp}
            onChange={onRsvp}
            className="mt-4 max-w-full flex-wrap"
          />
        ) : null}
      </div>
    </article>
  );
}
