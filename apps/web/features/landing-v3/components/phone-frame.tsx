import { cn } from "@repo/ui/lib/utils";
import React from "react";

import type { ReactNode } from "react";

interface IPhoneFrameProps {
  /** Describes the screen for assistive technology; the screen itself is decorative. */
  readonly label: string;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * A device frame for recreated Highrable app screens. The screen always renders in the app's light
 * theme, the way the product looks by default, whatever theme the landing page uses.
 */
export function PhoneFrame({ label, children, className }: IPhoneFrameProps) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "relative aspect-[9/19] w-full rounded-[2.75rem] bg-[#1a1a1a] p-[9px] shadow-[0_40px_80px_-30px_rgb(124_45_0/0.45),0_0_0_1px_rgb(255_255_255/0.06)_inset]",
        className,
      )}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[2.2rem] bg-[#f9f9f9] text-[#1a1a1a]">
        <div
          className="absolute top-2 left-1/2 z-20 h-[22px] w-[84px] -translate-x-1/2 rounded-full bg-[#1a1a1a]"
          aria-hidden="true"
        />
        <div className="h-full w-full" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}
