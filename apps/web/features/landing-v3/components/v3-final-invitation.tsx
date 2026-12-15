import React from "react";

import { TAGLINE } from "../constants/landing-v3.constants";
import { V3JoinButton } from "./v3-join-button";

/**
 * A thin, hand-drawn brush swoosh under "Highrable.": two overlapping strokes with round caps give
 * it a slightly uneven, brushed edge without getting heavy.
 */
function BrushStroke() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 300 24"
      preserveAspectRatio="none"
      className="pointer-events-none absolute -bottom-[0.14em] left-[2%] h-[0.22em] w-[94%] overflow-visible"
    >
      <defs>
        <linearGradient id="final-brush-gradient" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#ff8703" />
          <stop offset="1" stopColor="#fe6002" />
        </linearGradient>
      </defs>
      <path
        d="M4 16 C 60 9, 130 6, 200 8 S 276 12, 296 7"
        fill="none"
        stroke="url(#final-brush-gradient)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M22 18 C 90 12, 170 10, 240 12 S 282 13, 290 11"
        fill="none"
        stroke="url(#final-brush-gradient)"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

/** The closing screen of the stage: the tagline and one more Join button. */
export function FinalInvitationContent() {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-56 left-1/2 size-208 -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_140_66/0.22),transparent)]"
      />
      <img
        src="/logo/highrable-icon.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -bottom-20 size-80 rotate-[-8deg] rounded-[4.5rem] opacity-90 shadow-[0_30px_60px_-20px_rgb(124_45_0/0.5)] sm:size-96"
      />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center px-5 pb-16 text-center">
        {/* Two fixed lines, with the brand name in the Highrable orange gradient. */}
        <h2
          id="final-invitation-title"
          aria-label={TAGLINE}
          className="text-[clamp(1.75rem,min(7vw,8svh),4.75rem)] leading-[0.98] font-extrabold tracking-[-0.045em]"
        >
          <span className="block whitespace-nowrap">Where fair work</span>
          <span className="block whitespace-nowrap">
            keeps you{" "}
            <span className="relative inline-block">
              <span className="bg-[linear-gradient(to_right,#ff8703,#fe6002)] bg-clip-text text-transparent">
                Highrable.
              </span>
              <BrushStroke />
            </span>
          </span>
        </h2>
        <p className="mt-6 max-w-md text-lg leading-relaxed font-medium text-muted-foreground">
          Post a job or find your next one. Come join us.
        </p>
        <div className="mt-8">
          <V3JoinButton tone="brand" />
        </div>
        <p className="mt-4 text-sm font-medium text-muted-foreground">
          Join with a Stellar wallet or a passkey.
        </p>
      </div>
    </>
  );
}
