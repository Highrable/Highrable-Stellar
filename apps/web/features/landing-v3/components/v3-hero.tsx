"use client";

import { withModeHref } from "@/features/mode/mode-config";
import GradientWaves from "@repo/ui/components/highrable/gradient-waves";
import { useThemeMode } from "@repo/ui/hooks/use-theme-mode";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import React from "react";

import { HERO_LINE, HERO_LINE_DETAIL } from "../constants/landing-v3.constants";

/**
 * The three-second screen's copy, shown as the first step of the pinned stage. Read top to bottom
 * it answers: what is it (headline), why trust it (the Verified Funded chip over a real job list,
 * rendered by the stage), and what to do (Find Work or Post a Job, the same actions as landing-v2).
 * Phones get a shorter version: one line of copy, the two actions side by side, and no chip.
 */
export function HeroCopy() {
  return (
    <>
      <h1
        id="landing-hero-title"
        className="max-w-[13ch] text-[clamp(2.5rem,min(9vw,9svh),5.75rem)] leading-[0.95] font-extrabold tracking-[-0.045em] text-balance"
      >
        Funded first.{" "}
        <span className="bg-[linear-gradient(to_right,#ff8703,#fe6002)] bg-clip-text text-transparent">
          Paid on approval.
        </span>
      </h1>
      <p className="mt-4 max-w-xl text-[clamp(0.9375rem,2svh,1.1875rem)] leading-relaxed font-medium text-muted-foreground max-sm:text-balance">
        {HERO_LINE}
        <span className="max-sm:hidden"> {HERO_LINE_DETAIL}</span>
      </p>
      <div className="mt-6 flex w-full max-w-md justify-center gap-3">
        <Link
          href={withModeHref("/marketplace", "freelancer")}
          className="hr-v2-button-primary hr-button-hover-shadow flex min-h-11 items-center justify-center gap-2 rounded-xl px-6 py-3 font-mono text-xs font-bold tracking-widest whitespace-nowrap uppercase transition-opacity hover:opacity-90 max-sm:flex-1 max-sm:px-3"
        >
          Find Work
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
        <Link
          href={withModeHref("/post-job", "client")}
          className="hr-button-hover-shadow hr-text-accent flex min-h-11 items-center justify-center rounded-lg border border-highrable-orange-3 px-6 py-3 font-mono text-xs font-bold tracking-widest whitespace-nowrap uppercase transition-colors hover:bg-transparent max-sm:flex-1 max-sm:rounded-xl max-sm:px-3"
        >
          Post a Job
        </Link>
      </div>
    </>
  );
}

/** The same React Bits GradientWaves background, with the same colours, as the landing-v2 hero. */
export function HeroWaves() {
  const { isDarkMode } = useThemeMode();

  return (
    <GradientWaves
      horizonColor={isDarkMode ? "#171717" : "#FFF8F1"}
      waveColor={isDarkMode ? "#332113" : "#FFE0C2"}
      crestColor={isDarkMode ? "#A95008" : "#FF8C42"}
      speed={0.25}
      amplitude={5}
      swell={40}
      detail="low"
      grainIntensity={0.03}
      parallaxStrength={0.35}
      className="absolute inset-0"
    />
  );
}
