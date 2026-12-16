/**
 * Notice: one box for every hint, warning, error and confirmation on a page.
 *
 * - `info`: plain-language explanations. `warning`: check before going on.
 * - `danger`: something failed; say what happened and what to do.
 * - `success`: an action finished; pair with what happens next.
 * - `neutral`: background facts.
 *
 * The whole box carries the tone (soft background, matching border, 18px icon).
 * Optional one-line `title` and one `action`. Don't stack more than two.
 * Replaces RouteCallout, Alert, the per-feature guard notices and
 * hand-written left-stripe callouts.
 */

import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";

import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../../../lib/utils";

export type TNoticeTone = "info" | "success" | "warning" | "danger" | "neutral";

const TONES: Record<TNoticeTone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: { box: "border-info-line bg-info-soft", icon: "text-info-text", Icon: Info },
  success: {
    box: "border-success-line bg-success-soft",
    icon: "text-success-text",
    Icon: CheckCircle2,
  },
  warning: {
    box: "border-warning-line bg-warning-soft",
    icon: "text-warning-text",
    Icon: AlertTriangle,
  },
  danger: {
    box: "border-danger-line bg-danger-soft",
    icon: "text-danger-text",
    Icon: OctagonAlert,
  },
  neutral: { box: "border-line bg-surface-sunken", icon: "text-ink-2", Icon: Info },
};

interface INoticeProps extends Omit<ComponentProps<"div">, "title"> {
  readonly tone?: TNoticeTone;
  readonly title?: ReactNode;
  /** One secondary button or link. */
  readonly action?: ReactNode;
  /** Replace the tone's icon when a more specific one helps recognition. */
  readonly icon?: LucideIcon;
}

export function Notice({
  tone = "info",
  title,
  action,
  icon,
  className,
  children,
  role,
  ...props
}: INoticeProps) {
  const { box, icon: iconColour, Icon: ToneIcon } = TONES[tone];
  const Icon = icon ?? ToneIcon;
  return (
    <div
      role={role ?? (tone === "danger" ? "alert" : tone === "neutral" ? undefined : "status")}
      className={cn(
        "flex gap-3 rounded-hr-md border px-4 py-3 text-body-sm text-ink",
        box,
        className,
      )}
      {...props}
    >
      <Icon className={cn("mt-px size-[18px] flex-none", iconColour)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="m-0 mb-0.5 font-semibold">{title}</p> : null}
        {children ? <div className="[&_p]:m-0">{children}</div> : null}
        {action ? <div className="mt-3 flex flex-wrap gap-2">{action}</div> : null}
      </div>
    </div>
  );
}
