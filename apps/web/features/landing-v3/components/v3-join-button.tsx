"use client";

import { LandingConnectButton } from "@/features/landing-v2/components/landing-connect-button";
import { cn } from "@repo/ui/lib/utils";
import React from "react";

const TONE_CLASSES = {
  /** The Highrable orange gradient used by the app's primary buttons. */
  brand:
    "bg-[linear-gradient(to_right,#ff8703,#fe6002)] text-white shadow-[0_14px_30px_-12px_rgb(254_96_2/0.6)] hover:brightness-105 focus-visible:ring-[#b94a00] focus-visible:ring-offset-background",
} as const;

interface IV3JoinButtonProps {
  readonly tone?: keyof typeof TONE_CLASSES;
  readonly className?: string;
}

/**
 * "Join Highrable" opens the same wallet/passkey picker as Login. New accounts continue into
 * onboarding (role choice and profile); returning accounts go to their workspace.
 */
export function V3JoinButton({ tone = "brand", className }: IV3JoinButtonProps) {
  return (
    <LandingConnectButton
      label="Join Highrable"
      className={cn(
        "inline-flex h-14 items-center justify-center rounded-2xl px-8 font-sans text-base font-bold tracking-tight normal-case transition-[background-color,filter,transform] focus-visible:ring-2 focus-visible:ring-offset-4 focus-visible:outline-none motion-safe:active:scale-[0.98]",
        TONE_CLASSES[tone],
        className,
      )}
    />
  );
}
