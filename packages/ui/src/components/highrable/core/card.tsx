/**
 * Card: the one container for a block of content.
 *
 * - `product` (default): surface, thin `line` border, 16px corners, no shadow.
 *   One card per job the user does on the page ("Payment", "Applicants").
 * - `social`: 24px corners and the warm tactile shadow, for Newsfeed, Messages
 *   and community surfaces only.
 *
 * Pass `title` (and optional `description` / `action`) for the header row and
 * `footer` for right-aligned buttons. Use `Inset` for a block inside a card;
 * never put a card inside a card. Replaces SectionCard, RoutePanel, `hr-panel`,
 * `hr-card-surface` and hand-written bordered boxes.
 */

import type { ComponentProps, ReactNode } from "react";

import { cn } from "../../../lib/utils";

interface ICardProps extends Omit<ComponentProps<"section">, "title"> {
  readonly variant?: "product" | "social";
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  /** A secondary or ghost button beside the title. Never a primary button. */
  readonly action?: ReactNode;
  readonly footer?: ReactNode;
  /** Heading level for the title. Default h2. */
  readonly headingLevel?: "h2" | "h3" | "h4";
  readonly bodyClassName?: string;
}

export function Card({
  variant = "product",
  title,
  description,
  action,
  footer,
  headingLevel: Heading = "h2",
  className,
  bodyClassName,
  children,
  ...props
}: ICardProps) {
  return (
    <section
      data-hr-card={variant}
      className={cn(
        "min-w-0 border border-line bg-surface text-ink",
        variant === "social" ? "rounded-hr-xl shadow-tactile" : "rounded-hr-lg",
        className,
      )}
      {...props}
    >
      {title ? (
        <CardHead title={title} description={description} action={action} as={Heading} />
      ) : null}
      {children ? (
        <div
          className={cn(
            title ? "px-4 pt-3 pb-4 sm:px-6 sm:pt-4 sm:pb-6" : "p-4 sm:p-6",
            bodyClassName,
          )}
        >
          {children}
        </div>
      ) : null}
      {footer ? <CardFoot>{footer}</CardFoot> : null}
    </section>
  );
}

interface ICardHeadProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
  readonly as?: "h2" | "h3" | "h4";
  readonly className?: string;
}

/** Card header row: title, optional one-line description, optional action. */
export function CardHead({
  title,
  description,
  action,
  as: Heading = "h2",
  className,
}: ICardHeadProps) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5",
        className,
      )}
    >
      <div className="min-w-0">
        <Heading className="m-0 text-card-title text-ink">{title}</Heading>
        {description ? <p className="mt-0.5 text-body-sm text-ink-2">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-none flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}

/** Card footer: right-aligned buttons above a `line` divider. */
export function CardFoot({ className, ...props }: ComponentProps<"footer">) {
  return (
    <footer
      className={cn(
        "flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3 sm:px-6 sm:py-4",
        className,
      )}
      {...props}
    />
  );
}

/** Inset: a grey block inside a card (a quote, an address, a breakdown). No border. */
export function Inset({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-hr-md bg-surface-sunken p-4", className)} {...props} />;
}
