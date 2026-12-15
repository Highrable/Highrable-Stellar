/**
 * CommunityCard: a group or a page in a list (discover, search, "Your
 * Groups"). One component for both so new community types slot in.
 * `kind="group"`: people join; footer shows a member stack and Join (or
 * Requested for private groups). `kind="page"`: people follow; footer shows a
 * short fact and Follow. Cover is the uploaded image or the mode's accent
 * gradient; the logo is a square Avatar overlapping it. One line under the
 * name says what it is and how big ("Private group, 1,240 members").
 * Social look: radius-xl and the tactile shadow.
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Avatar } from "./avatar";

export function communityLine(
  kind: "group" | "page",
  count: number,
  privacy: "public" | "private" = "public",
): string {
  const n = count.toLocaleString();
  if (kind === "page") return `Page, ${n} ${count === 1 ? "follower" : "followers"}`;
  return `${privacy === "private" ? "Private" : "Public"} group, ${n} ${count === 1 ? "member" : "members"}`;
}

export function CommunityCover({
  src,
  tall = false,
}: {
  readonly src?: string | null;
  readonly tall?: boolean;
}) {
  return (
    <div className={cn("hr-accent-fill bg-cover bg-center", tall ? "h-40" : "h-[88px]")}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : null}
    </div>
  );
}

interface ICommunityCardProps {
  readonly kind: "group" | "page";
  readonly name: string;
  readonly href?: string;
  readonly summary?: ReactNode;
  readonly privacy?: "public" | "private";
  readonly count: number;
  readonly cover?: string | null;
  readonly logo?: string | null;
  /** Left side of the footer: an AvatarStack or a short fact ("2 open jobs"). */
  readonly footerMeta?: ReactNode;
  /** Join, Requested or Follow button. */
  readonly action?: ReactNode;
  readonly className?: string;
}

export function CommunityCard({
  kind,
  name,
  href,
  summary,
  privacy = "public",
  count,
  cover,
  logo,
  footerMeta,
  action,
  className,
}: ICommunityCardProps) {
  return (
    <article
      className={cn(
        "overflow-hidden rounded-hr-xl border border-line bg-surface shadow-tactile",
        className,
      )}
    >
      <CommunityCover src={cover} />
      <div className="px-5 pb-5">
        <div className="-mt-7">
          <Avatar
            name={name}
            src={logo}
            size="lg"
            shape="community"
            className="border-2 border-surface"
          />
        </div>
        <h3 className="mt-2 mb-0 text-card-title text-ink">
          {href ? (
            <a
              href={href}
              className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {name}
            </a>
          ) : (
            name
          )}
        </h3>
        <div className="text-caption text-ink-2">{communityLine(kind, count, privacy)}</div>
        {summary ? (
          <p className="mt-2 mb-0 line-clamp-2 text-body-sm text-ink-2">{summary}</p>
        ) : null}
        {footerMeta || action ? (
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="min-w-0">{footerMeta}</span>
            {action}
          </div>
        ) : null}
      </div>
    </article>
  );
}
