"use client";

import { useEffect } from "react";

import type { RefObject } from "react";

/** Matches the height from which landing-v3.module.css makes snapping mandatory. */
const SNAP_QUERY = "(min-height: 36rem)";
/** Wheel travel, in px, that counts as a deliberate scroll rather than a jitter. */
const MIN_TRAVEL = 8;
/** A pause this long, in ms, ends a gesture. Trackpad momentum sends events closer together. */
const GESTURE_GAP = 150;
/** No second step starts until the previous one has had time to land, in ms. */
const STEP_TIME = 600;
/** Firefox can report wheel travel in lines instead of pixels. */
const LINE_HEIGHT = 16;

/**
 * Moves the deck one section per wheel or trackpad gesture, in the direction of the gesture.
 *
 * CSS scroll-snap alone isn't enough here: Chrome only moves on when a single wheel gesture covers
 * more than half the screen, and otherwise slides back, so a gentle scroll up ended in a scroll
 * down. Touch and keyboard scrolling don't have this problem and stay native.
 */
export function useWheelSteps(deck: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = deck.current;
    if (!root || typeof window.matchMedia !== "function") return;
    const snaps = window.matchMedia(SNAP_QUERY);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let travel = 0;
    let stepped = false;
    let steppedAt = -Infinity;
    let lastAt = -Infinity;
    let lastDelta = 0;

    const onWheel = (event: WheelEvent) => {
      // Leave pinch-zoom, sideways scrolling and short (non-mandatory) viewports to the browser.
      if (event.defaultPrevented || event.ctrlKey || !snaps.matches) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

      const viewport = window.innerHeight;
      const y = window.scrollY;
      const stops = Array.from(
        root.querySelectorAll<HTMLElement>("[data-deck-section]"),
        (section) => section.getBoundingClientRect().top + y,
      );
      if (stops.length === 0) return;
      // The footer is the last stop. When it is taller than the screen the rest scrolls freely.
      const pageEnd = document.documentElement.scrollHeight - viewport;
      const footerStop = Math.min(stops[stops.length - 1]! + viewport, pageEnd);
      stops.push(footerStop);

      const delta = event.deltaY * (event.deltaMode === 1 ? LINE_HEIGHT : 1);
      const direction = Math.sign(delta);
      const now = event.timeStamp;
      const landing = now - steppedAt < STEP_TIME;
      if (!landing && (y > footerStop + 1 || (direction > 0 && y >= footerStop - 1))) return;

      event.preventDefault();

      const isNewGesture =
        now - lastAt > GESTURE_GAP ||
        direction !== Math.sign(lastDelta) ||
        // Momentum only fades, so a clear jump in speed is a fresh swipe.
        Math.abs(delta) > Math.abs(lastDelta) * 1.5 + 10;
      lastAt = now;
      lastDelta = delta;
      if (isNewGesture) {
        travel = 0;
        stepped = false;
      }
      // A new gesture made while the last step is landing takes effect once it has.
      if (landing || stepped) return;
      travel += delta;
      if (Math.abs(travel) < MIN_TRAVEL) return;

      const current = stops.reduce(
        (nearest, stop, index) =>
          Math.abs(stop - y) < Math.abs(stops[nearest]! - y) ? index : nearest,
        0,
      );
      const target = stops[current + direction];
      stepped = true;
      if (target === undefined) return;
      steppedAt = now;
      window.scrollTo({ top: target, behavior: reducedMotion.matches ? "instant" : "smooth" });
    };

    // Not passive: the handler replaces the browser's own wheel scroll.
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [deck]);
}
