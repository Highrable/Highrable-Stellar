"use client";

import { MotionConfig } from "framer-motion";
import React from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";

import type { ReactNode } from "react";

import { useWheelSteps } from "../hooks/use-wheel-steps";
import styles from "../landing-v3.module.css";
import { V3Navbar } from "./v3-navbar";
import { V3SectionRail } from "./v3-section-rail";

const ActiveSectionContext = createContext("top");

/** The id of the deck section (or stage step) that currently fills the screen. */
export function useActiveDeckSection() {
  return useContext(ActiveSectionContext);
}

/** Tracks which full-screen section, or pinned-stage step, fills most of the viewport. */
function useActiveSection(container: React.RefObject<HTMLElement | null>) {
  const [activeId, setActiveId] = useState("top");

  useEffect(() => {
    const root = container.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const sections = root.querySelectorAll<HTMLElement>("[data-deck-section]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.getAttribute("data-deck-section") ?? "top");
          }
        }
      },
      { threshold: 0.55 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [container]);

  return activeId;
}

/**
 * The snapping single-column deck: fixed navbar, section rail, then one section per screen.
 * Touch, arrow keys, Page Up/Down and Space use native CSS scroll-snap (see
 * landing-v3.module.css); the wheel and trackpad go through `useWheelSteps`. Each moves one step.
 */
export function V3Deck({ children }: { children: ReactNode }) {
  const deckRef = useRef<HTMLDivElement>(null);
  const activeId = useActiveSection(deckRef);
  useWheelSteps(deckRef);

  return (
    // With reduced motion preferred, framer drops the transforms and keeps short fades.
    <MotionConfig reducedMotion="user">
      <ActiveSectionContext.Provider value={activeId}>
        <V3Navbar />
        <V3SectionRail activeId={activeId} />
        <div ref={deckRef} className={styles.deck}>
          {children}
        </div>
      </ActiveSectionContext.Provider>
    </MotionConfig>
  );
}
