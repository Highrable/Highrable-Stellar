import { Card, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/ui/card";
import { cn } from "@repo/ui/lib/utils";
import React from "react";

import type { ComponentProps, ReactNode } from "react";

interface IRoutePanelProps extends ComponentProps<typeof Card> {}

interface IRoutePanelHeaderProps extends Omit<ComponentProps<typeof CardHeader>, "title"> {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly eyebrow?: ReactNode;
  readonly icon?: ReactNode;
  readonly action?: ReactNode;
}

type TRouteCalloutTone = "neutral" | "warning" | "danger" | "success";

interface IRouteCalloutProps extends ComponentProps<"div"> {
  readonly tone?: TRouteCalloutTone;
  readonly icon?: ReactNode;
}

interface IRouteEmptyStateProps extends Omit<ComponentProps<"div">, "title"> {
  readonly title?: ReactNode;
  readonly description: ReactNode;
  readonly icon?: ReactNode;
  readonly action?: ReactNode;
}

const ROUTE_CALLOUT_CLASSES: Record<TRouteCalloutTone, string> = {
  neutral: "border-line text-ink-2",
  warning: "border-warning-line bg-warning-soft text-warning-text",
  danger: "border-danger-line bg-danger-soft text-danger-text",
  success: "border-success-line bg-success-soft text-success-text",
};

/** @deprecated Use `Card` from `@repo/ui/components/highrable/core/card` instead. */
export function RoutePanel({ className, ...props }: IRoutePanelProps) {
  return <Card className={cn("hr-panel gap-0 rounded-xl py-0", className)} {...props} />;
}

/** @deprecated Use `Card` (title, description, action) or `CardHead` from `@repo/ui/components/highrable/core/card`. */
export function RoutePanelHeader({
  title,
  description,
  eyebrow,
  icon,
  action,
  className,
  ...props
}: IRoutePanelHeaderProps) {
  return (
    <CardHeader
      className={cn("gap-3 border-b px-5 pt-5 pb-5 [.border-b]:pb-5", className)}
      {...props}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          {eyebrow ? <p className="font-mono text-caption text-ink-3">{eyebrow}</p> : null}
          <CardTitle className="flex items-center gap-2 text-base leading-tight font-semibold text-ink">
            {icon ? (
              <span className="shrink-0 text-ink-3 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
            ) : null}
            {title}
          </CardTitle>
          {description ? (
            <CardDescription className="text-body-sm leading-relaxed text-ink-2">
              {description}
            </CardDescription>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
    </CardHeader>
  );
}

/** @deprecated Use `Notice` from `@repo/ui/components/highrable/core/notice` instead. */
export function RouteCallout({
  tone = "neutral",
  icon,
  className,
  children,
  ...props
}: IRouteCalloutProps) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 border-l-2 py-2.5 pr-3 pl-3 text-body-sm leading-relaxed",
        ROUTE_CALLOUT_CLASSES[tone],
        className,
      )}
      {...props}
    >
      {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** @deprecated Use `EmptyState` from `@repo/ui/components/highrable/core/empty-state` instead. */
export function RouteEmptyState({
  title,
  description,
  icon,
  action,
  className,
  ...props
}: IRouteEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-1.5 rounded-2xl border border-dashed border-line px-4 py-6 text-left",
        className,
      )}
      {...props}
    >
      <div className="flex items-start gap-2.5">
        {icon ? (
          <span className="mt-0.5 shrink-0 text-ink-3 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
        ) : null}
        <div className="min-w-0 space-y-0.5">
          {title ? <p className="text-body-sm font-medium text-ink">{title}</p> : null}
          <p className="max-w-xl text-body-sm leading-relaxed text-ink-2">{description}</p>
        </div>
      </div>
      {action ? <div className={icon ? "pt-1.5 pl-6.5" : "pt-1.5"}>{action}</div> : null}
    </div>
  );
}
