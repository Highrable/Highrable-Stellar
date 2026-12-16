"use client";

/**
 * Skeleton: grey placeholder shapes shown during the first load of a page or
 * section, shaped like the real content so nothing jumps when it arrives.
 *
 * Pieces: `text` (12px), `title` (18px), `circle`, `button`, `media` (16:9).
 * Wrap a layout in `SkeletonGroup`: it waits 300ms before showing (so fast
 * loads don't flash), sets `aria-busy`, and adds hidden "Loading" text. The
 * shimmer stops under Reduce Motion. For button actions use the button's own
 * spinner, not a skeleton. Ready-made layouts below; build others from pieces.
 */

import { useEffect, useState } from "react";

import type { CSSProperties, ReactNode } from "react";

import { cn } from "../../../lib/utils";

type TSkeletonVariant = "text" | "title" | "circle" | "button" | "media";

const VARIANT_CLASSES: Record<TSkeletonVariant, string> = {
  text: "my-1.5 h-3 rounded-hr-sm",
  title: "my-[3px] h-[18px] rounded-hr-sm",
  circle: "flex-none rounded-full",
  button: "h-10 rounded-hr-md",
  media: "aspect-video rounded-hr-md",
};

interface ISkeletonProps {
  readonly variant?: TSkeletonVariant;
  readonly width?: CSSProperties["width"];
  readonly height?: CSSProperties["height"];
  readonly className?: string;
}

export function Skeleton({ variant = "text", width, height, className }: ISkeletonProps) {
  const size = variant === "circle" ? (width ?? 40) : undefined;
  return (
    <span
      aria-hidden="true"
      style={{ width: size ?? width, height: size ?? height }}
      className={cn(
        "relative block overflow-hidden bg-[color-mix(in_srgb,var(--line)_70%,var(--surface-sunken))]",
        "after:absolute after:inset-0 after:-translate-x-full after:animate-[hr-shimmer_1.4s_ease-in-out_infinite] after:bg-linear-to-r after:from-transparent after:via-[color-mix(in_srgb,var(--surface)_70%,transparent)] after:to-transparent after:content-[''] motion-reduce:after:hidden",
        VARIANT_CLASSES[variant],
        className,
      )}
    />
  );
}

interface ISkeletonGroupProps {
  readonly children: ReactNode;
  /** What is loading, for screen readers ("Loading jobs"). */
  readonly label?: string;
  /** Delay before showing, in ms. Default 300. */
  readonly delay?: number;
  readonly className?: string;
}

export function SkeletonGroup({
  children,
  label = "Loading",
  delay = 300,
  className,
}: ISkeletonGroupProps) {
  const [visible, setVisible] = useState(delay <= 0);
  useEffect(() => {
    if (delay <= 0) return;
    const timer = window.setTimeout(() => setVisible(true), delay);
    return () => window.clearTimeout(timer);
  }, [delay]);

  return (
    <div aria-busy="true" className={className}>
      <span className="sr-only" role="status">
        {label}
      </span>
      {visible ? children : null}
    </div>
  );
}

const WIDTHS = ["100%", "85%", "60%"];

/** A product card with a title and three varied lines. */
export function JobCardSkeleton({ count = 1 }: { readonly count?: number }) {
  return (
    <SkeletonGroup label="Loading jobs" className="grid gap-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="rounded-hr-lg border border-line bg-surface p-4 sm:p-6">
          <Skeleton variant="title" width="55%" />
          {WIDTHS.map((width) => (
            <Skeleton key={width} width={width} />
          ))}
          <div className="mt-4 flex gap-2">
            <Skeleton variant="button" width={120} />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** A Newsfeed post: avatar, name lines, body and media. */
export function PostSkeleton({ count = 1 }: { readonly count?: number }) {
  return (
    <SkeletonGroup label="Loading posts" className="grid gap-4">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-hr-xl border border-line bg-surface px-5 py-4 shadow-tactile"
        >
          <div className="flex items-center gap-3">
            <Skeleton variant="circle" width={40} />
            <div className="grid min-w-0 flex-1 gap-0.5">
              <Skeleton width="40%" />
              <Skeleton width="25%" />
            </div>
          </div>
          <Skeleton className="mt-3" width="90%" />
          <Skeleton width="70%" />
          <Skeleton variant="media" className="mt-3" />
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** The showcase tray: circles with a name line under each. */
export function ShowcaseTraySkeleton({ count = 6 }: { readonly count?: number }) {
  return (
    <SkeletonGroup label="Loading showcases" className="flex gap-4 overflow-hidden">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="grid w-[76px] flex-none justify-items-center gap-1.5">
          <Skeleton variant="circle" width={64} />
          <Skeleton width={52} />
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** A StatRow strip. */
export function StatsSkeleton({ count = 3 }: { readonly count?: number }) {
  return (
    <SkeletonGroup
      label="Loading figures"
      className="grid grid-cols-2 rounded-hr-lg border border-line bg-surface sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="px-5 py-4">
          <Skeleton width="50%" />
          <Skeleton variant="title" width="70%" />
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** DataTable rows. */
export function TableRowsSkeleton({
  rows = 5,
  columns = 4,
}: {
  readonly rows?: number;
  readonly columns?: number;
}) {
  return (
    <SkeletonGroup
      label="Loading rows"
      className="overflow-hidden rounded-hr-lg border border-line bg-surface"
    >
      <div className="h-10 bg-surface-sunken" />
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="grid gap-4 border-t border-line px-4 py-3"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, column) => (
            <Skeleton key={column} width={WIDTHS[(row + column) % WIDTHS.length]} />
          ))}
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** The Messages conversation list. */
export function ConversationsSkeleton({ count = 5 }: { readonly count?: number }) {
  return (
    <SkeletonGroup
      label="Loading conversations"
      className="overflow-hidden rounded-hr-lg border border-line bg-surface"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0"
        >
          <Skeleton variant="circle" width={40} />
          <div className="grid min-w-0 flex-1 gap-0.5">
            <Skeleton width="45%" />
            <Skeleton width={WIDTHS[index % WIDTHS.length]} />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}
