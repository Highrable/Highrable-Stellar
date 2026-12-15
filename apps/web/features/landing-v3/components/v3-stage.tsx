"use client";

import { cn } from "@repo/ui/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import React from "react";

import {
  DECK_SECTIONS,
  FEATURE_SLIDES,
  HERO_CHIP,
  PHONE_SCREEN_LABELS,
} from "../constants/landing-v3.constants";
import { PhoneScreen } from "./phone-screens";
import { CHIP_POSITION_CLASS, NotificationChip, RisingPhone, STAGE_EASE } from "./phone-stage";
import { useActiveDeckSection } from "./v3-deck";
import { FinalInvitationContent } from "./v3-final-invitation";
import { HeroCopy, HeroWaves } from "./v3-hero";
import { HowItWorksContent } from "./v3-how-it-works";

/** Steps 0–5 show the phone: the hero, then the strengths. Each has a screen and a notification. */
const PHONE_STEPS = [
  { id: "top", screen: "marketplace", chip: HERO_CHIP },
  ...FEATURE_SLIDES.map(({ id, screen, chip }) => ({ id, screen, chip })),
] as const;

const FADE = { duration: 0.5, ease: STAGE_EASE } as const;
const FEATURE_COUNT_LABEL = String(FEATURE_SLIDES.length).padStart(2, "0");

/** Steps 6 and 7 are full-screen panels without the phone: how it works, then the invitation. */
const HOW_IT_WORKS_STEP = PHONE_STEPS.length;
const JOIN_STEP = HOW_IT_WORKS_STEP + 1;

/** Which step the stage shows; every deck section is a step, in `DECK_SECTIONS` order. */
function useStageIndex() {
  const activeId = useActiveDeckSection();
  const deckIndex = DECK_SECTIONS.findIndex((section) => section.id === activeId);
  return Math.max(deckIndex, 0);
}

/** A full-screen panel step. It fades in over the stage and turns inert while hidden. */
function StagePanel({
  index,
  active,
  children,
}: {
  index: number;
  active: number;
  children: React.ReactNode;
}) {
  const isActive = index === active;
  return (
    <motion.div
      initial={false}
      animate={{ opacity: isActive ? 1 : 0, y: isActive ? 0 : index < active ? -24 : 24 }}
      transition={
        isActive
          ? { duration: 0.5, delay: 0.18, ease: STAGE_EASE }
          : { duration: 0.2, ease: STAGE_EASE }
      }
      data-active={isActive}
      inert={isActive ? undefined : true}
      className={cn(
        "absolute inset-0 z-20 flex flex-col justify-center overflow-hidden pt-18",
        !isActive && "pointer-events-none",
      )}
    >
      {children}
    </motion.div>
  );
}

/** Copy for one step: visible and interactive only while active, stacked in a shared grid cell. */
function StepCopy({
  index,
  active,
  inertWhenHidden = false,
  children,
}: {
  index: number;
  active: number;
  /** Set for copy with links or buttons, so hidden controls can't take focus. */
  inertWhenHidden?: boolean;
  children: React.ReactNode;
}) {
  const isActive = index === active;
  return (
    <motion.div
      initial={false}
      animate={{ opacity: isActive ? 1 : 0, y: isActive ? 0 : index < active ? -18 : 18 }}
      // The outgoing copy leaves fast and the incoming copy waits for it, so the two never overlap.
      transition={
        isActive
          ? { duration: 0.45, delay: 0.18, ease: STAGE_EASE }
          : { duration: 0.2, ease: STAGE_EASE }
      }
      data-active={isActive}
      inert={inertWhenHidden && !isActive ? true : undefined}
      className={cn(
        "col-start-1 row-start-1 flex flex-col items-center self-center",
        !isActive && "pointer-events-none",
      )}
    >
      {children}
    </motion.div>
  );
}

/**
 * The whole landing page above the footer on one pinned stage: the hero, the five strengths, how it
 * works and the invitation. The track is one screen tall per step and holds an invisible snap point
 * for each; the stage stays stuck to the viewport while the page snaps from point to point, so
 * nothing scrolls. The phone never moves through the hero and strengths; only the copy, its screen,
 * the notification and the background change, with a crossfade. For the last two steps the phone
 * fades away and a full-screen panel fades in its place.
 *
 * Every step's copy stays in the DOM (stacked in one grid cell) so the stage keeps a steady height
 * and screen readers can read the strengths in order. The hero's copy holds the Join button, so it
 * turns inert while hidden.
 */
export function V3Stage() {
  const active = useStageIndex();
  const showsPhone = active < PHONE_STEPS.length;
  // On the panel steps the phone keeps the last strength's screen while it fades away.
  const phoneIndex = Math.min(active, PHONE_STEPS.length - 1);
  const activeStep = PHONE_STEPS[phoneIndex]!;
  const onHero = active === 0;

  return (
    <section
      aria-labelledby="landing-hero-title"
      className="relative"
      style={{ height: `${DECK_SECTIONS.length * 100}svh` }}
    >
      {DECK_SECTIONS.map((step, index) => (
        <div
          key={step.id}
          id={step.id}
          data-deck-section={step.id}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-svh snap-start snap-always"
          style={{ top: `${index * 100}svh` }}
        />
      ))}

      <div className="sticky top-0 flex h-svh min-h-144 flex-col overflow-hidden pt-18">
        {/* Hidden with display:none once faded, so the WebGL waves stop rendering off the hero. */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={
            onHero
              ? { opacity: 1, display: "block" }
              : { opacity: 0, transitionEnd: { display: "none" } }
          }
          transition={FADE}
          className="pointer-events-none absolute inset-0"
        >
          <HeroWaves />
        </motion.div>
        {/* A warm glow behind the phone ties the strengths back to the brand orange. */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: showsPhone && !onHero ? 1 : 0 }}
          transition={FADE}
          className="pointer-events-none absolute -bottom-40 left-1/2 size-176 -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_140_66/0.28),transparent)]"
        />

        {/* On phones the hero copy is short, so a minimum height keeps the phone low enough to leave
            air around the copy. */}
        <div className="relative mx-auto grid w-full max-w-3xl px-5 pt-[clamp(1rem,5svh,3.5rem)] text-center max-sm:min-h-[calc(10.5rem+23.2svh)]">
          <StepCopy index={0} active={active} inertWhenHidden>
            <HeroCopy />
          </StepCopy>

          <h2 className="sr-only">What makes Highrable different</h2>
          {FEATURE_SLIDES.map((slide, slideIndex) => (
            <StepCopy key={slide.id} index={slideIndex + 1} active={active}>
              <p className="text-[0.8125rem] font-bold tracking-[0.08em] text-[#b94a00] uppercase dark:text-[#ff8c42]">
                <span className="tabular-nums">
                  {String(slideIndex + 1).padStart(2, "0")}/{FEATURE_COUNT_LABEL}
                </span>
                <span aria-hidden="true"> · </span>
                {slide.label}
              </p>
              <h3 className="mt-3 max-w-[14ch] text-[clamp(2.25rem,min(7.5vw,8svh),4.75rem)] leading-[0.98] font-extrabold tracking-[-0.04em] text-balance">
                {slide.headline}
              </h3>
              <p className="mt-4 max-w-lg text-[clamp(0.9375rem,2svh,1.1875rem)] leading-relaxed text-muted-foreground">
                {slide.line}
              </p>
            </StepCopy>
          ))}
        </div>

        <motion.div
          initial={false}
          animate={{ opacity: showsPhone ? 1 : 0, y: showsPhone ? 0 : 60 }}
          transition={{ duration: 0.45, ease: STAGE_EASE }}
          aria-hidden={showsPhone ? undefined : true}
          className="relative mt-[clamp(1.25rem,4svh,2.5rem)] min-h-0 w-full flex-1"
        >
          <RisingPhone label={PHONE_SCREEN_LABELS[activeStep.screen]}>
            <div className="relative h-full">
              {PHONE_STEPS.map((step, index) => {
                const isActive = index === phoneIndex;
                return (
                  <motion.div
                    key={step.id}
                    initial={false}
                    animate={{ opacity: isActive ? 1 : 0, scale: isActive ? 1 : 0.97 }}
                    transition={FADE}
                    className="absolute inset-0"
                  >
                    <PhoneScreen id={step.screen} />
                  </motion.div>
                );
              })}
            </div>
          </RisingPhone>

          <AnimatePresence initial={false} mode="popLayout">
            {showsPhone ? (
              <motion.div
                key={activeStep.id}
                initial={{ opacity: 0, y: 16, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.95, transition: { duration: 0.2 } }}
                transition={{ duration: 0.45, delay: 0.3, ease: STAGE_EASE }}
                // On phones the chip would cover the hero's job list, so it first pops in on step 1.
                className={cn(CHIP_POSITION_CLASS, onHero && "max-sm:hidden")}
              >
                <NotificationChip title={activeStep.chip.title} detail={activeStep.chip.detail} />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>

        <StagePanel index={HOW_IT_WORKS_STEP} active={active}>
          <HowItWorksContent />
        </StagePanel>
        <StagePanel index={JOIN_STEP} active={active}>
          <FinalInvitationContent />
        </StagePanel>
      </div>
    </section>
  );
}
