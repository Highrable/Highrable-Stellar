/**
 * SocialSurface: wrap a social area (Newsfeed, Messages, groups, pages,
 * events) to give its buttons the warmer, tactile motion: they lift 1px on
 * hover and press in on click, and primary buttons get the social shadow.
 * Same tokens, same Button. Reduced-motion users get no movement.
 * Work, payment and admin pages never use it.
 */

import type { ComponentProps } from "react";

import { cn } from "../../../lib/utils";

export function SocialSurface({ className, ...props }: ComponentProps<"div">) {
  return <div data-surface="social" className={cn("hr-social", className)} {...props} />;
}
