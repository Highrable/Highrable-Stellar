/**
 * Error states. Every error says what happened in plain words and gives a way
 * out; it sits inside the normal app header so people never feel lost.
 *
 * - `ErrorPage`: a whole page can't be shown (404, 500, offline, Stellar
 *   network down, no access, signed out). The code (404, 500, 403) is a small
 *   line above the title; the title explains it in words. Show the support
 *   `reference` on 500s. Never claim a payment did or didn't happen here.
 * - `SectionError`: one card failed; only that card shows the error with a
 *   small Try Again. The rest of the page stays usable.
 * - `ConnectionBanner`: a strip under the header when the connection drops
 *   (warning) or comes back (success).
 *
 * Try Again reloads the same thing; it never resends a payment.
 */

import { AlertTriangle, CheckCircle2, WifiOff } from "lucide-react";

import type { TIconTileTone } from "./icon-tile";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { IconTile } from "./icon-tile";

interface IErrorPageProps {
  readonly icon: LucideIcon;
  readonly tone?: TIconTileTone;
  /** e.g. "404", "500", "403". */
  readonly code?: string;
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly actions?: ReactNode;
  /** Support code for server errors, shown so people can copy it to support. */
  readonly reference?: string;
  readonly className?: string;
}

export function ErrorPage({
  icon,
  tone = "neutral",
  code,
  title,
  description,
  actions,
  reference,
  className,
}: IErrorPageProps) {
  return (
    <div className={cn("mx-auto max-w-[520px] px-6 py-12", className)}>
      <IconTile icon={icon} tone={tone} size="lg" />
      {code ? (
        <p className="mt-4 mb-1 text-caption font-semibold text-ink-3 tabular-nums">Error {code}</p>
      ) : null}
      <h1 className={cn("m-0 text-[22px] leading-[30px] font-bold text-ink", !code && "mt-4")}>
        {title}
      </h1>
      <p className="mt-1.5 mb-5 max-w-[52ch] text-body text-ink-2">{description}</p>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      {reference ? (
        <p className="mt-5 mb-0 text-caption text-ink-3">
          Support code{" "}
          <code className="rounded-hr-sm bg-surface-sunken px-1.5 py-0.5 font-mono text-[12px] text-ink-2 select-all">
            {reference}
          </code>
        </p>
      ) : null}
    </div>
  );
}

interface ISectionErrorProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** Usually a small secondary "Try Again" button. */
  readonly action?: ReactNode;
  readonly className?: string;
}

export function SectionError({ title, description, action, className }: ISectionErrorProps) {
  return (
    <div role="alert" className={cn("flex flex-wrap items-center gap-3 px-6 py-5", className)}>
      <AlertTriangle className="size-5 flex-none text-danger-text" aria-hidden="true" />
      <div className="min-w-[220px] flex-1 text-body-sm text-ink-2">
        <strong className="block font-semibold text-ink">{title}</strong>
        {description}
      </div>
      {action}
    </div>
  );
}

interface IConnectionBannerProps {
  readonly state: "offline" | "online";
  readonly children?: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
}

export function ConnectionBanner({ state, children, action, className }: IConnectionBannerProps) {
  const offline = state === "offline";
  const Icon = offline ? WifiOff : CheckCircle2;
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5 text-body-sm text-ink",
        offline ? "border-warning-line bg-warning-soft" : "border-success-line bg-success-soft",
        className,
      )}
    >
      <Icon
        className={cn("size-4 flex-none", offline ? "text-warning-text" : "text-success-text")}
        aria-hidden="true"
      />
      <span className="flex-[1_1_200px]">
        {children ??
          (offline
            ? "You're offline. Changes you make now won't be saved."
            : "You're back online.")}
      </span>
      {action}
    </div>
  );
}
