/**
 * ProfileHeader: the top of a freelancer's or client's profile. Cover band
 * (photo, or plain surface-sunken), a round xl Avatar overlapping it, name,
 * headline, a facts row (location, "Available for Work" in success colour,
 * jobs finished on Highrable) and a compact LinkList. The owner gets "Edit
 * Profile"; visitors get "Message" and any hiring action that exists; the
 * parent passes them as `actions`. Product profiles use this flat card; the
 * Newsfeed profile uses it inside SocialSurface.
 */

import { CheckCircle2, MapPin } from "lucide-react";

import type { IProfileLink } from "./link-list";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Avatar } from "../social/avatar";
import { LinkList } from "./link-list";

interface IProfileHeaderProps {
  readonly name: string;
  readonly headline?: ReactNode;
  readonly avatarUrl?: string | null;
  readonly coverUrl?: string | null;
  readonly location?: ReactNode;
  readonly available?: boolean;
  /** "12 jobs finished on Highrable" */
  readonly jobsLine?: ReactNode;
  readonly links?: readonly IProfileLink[];
  readonly actions?: ReactNode;
  readonly className?: string;
}

export function ProfileHeader({
  name,
  headline,
  avatarUrl,
  coverUrl,
  location,
  available = false,
  jobsLine,
  links = [],
  actions,
  className,
}: IProfileHeaderProps) {
  return (
    <header
      className={cn("overflow-hidden rounded-hr-lg border border-line bg-surface", className)}
    >
      <div className="h-28 bg-surface-sunken">
        {coverUrl ? <img src={coverUrl} alt="" className="size-full object-cover" /> : null}
      </div>
      <div className="flex flex-wrap items-end gap-4 px-6 pb-5">
        <div className="-mt-12 self-start">
          <Avatar name={name} src={avatarUrl} size="xl" />
        </div>
        <div className="min-w-[220px] flex-1 self-start pt-3">
          <h1 className="m-0 text-[24px] leading-[30px] font-bold text-ink">{name}</h1>
          {headline ? (
            <div className="text-[15px] leading-[22px] text-ink-2">{headline}</div>
          ) : null}
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2 text-caption text-ink-2">
            {location ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden="true" />
                {location}
              </span>
            ) : null}
            {available ? (
              <span className="inline-flex items-center gap-1 text-success-text">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Available for Work
              </span>
            ) : null}
            {jobsLine ? <span>{jobsLine}</span> : null}
          </div>
          {links.length > 0 ? <LinkList links={links} compact className="mt-3" /> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
