import { cleanup, render } from "@testing-library/react";
// @vitest-environment jsdom
import React, { useRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useWheelSteps } from "./use-wheel-steps";

const SCREEN = 600;
const scrollTo = vi.fn();

function Deck() {
  const ref = useRef<HTMLDivElement>(null);
  useWheelSteps(ref);
  return (
    <div ref={ref} data-testid="deck">
      {[0, 1, 2].map((step) => (
        <div key={step} data-deck-section={step} />
      ))}
    </div>
  );
}

function renderAt(step: number, { tall = true } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-height") ? tall : false,
  }));
  vi.stubGlobal("scrollY", step * SCREEN);
  const deck = render(<Deck />).getByTestId("deck");
  deck.querySelectorAll("[data-deck-section]").forEach((section, index) => {
    section.getBoundingClientRect = () => ({ top: (index - step) * SCREEN }) as DOMRect;
  });
  return deck;
}

function wheel(deck: HTMLElement, deltaY: number, at: number, init: WheelEventInit = {}) {
  const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "timeStamp", { value: at });
  deck.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  scrollTo.mockClear();
  vi.stubGlobal("scrollTo", scrollTo);
  vi.stubGlobal("innerHeight", SCREEN);
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(SCREEN * 4);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("goes back to the first section on a gentle scroll up from the second", () => {
  const deck = renderAt(1);
  expect(wheel(deck, -10, 1000).defaultPrevented).toBe(true);
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
});

it("moves one section per gesture, ignoring trackpad momentum", () => {
  const deck = renderAt(1);
  for (let i = 0; i < 60; i++) wheel(deck, 40 - i * 0.5, 1000 + i * 16);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ top: 2 * SCREEN, behavior: "smooth" });

  wheel(deck, 40, 3000);
  expect(scrollTo).toHaveBeenCalledTimes(2);
});

it("leaves pinch-zoom and short viewports to the browser", () => {
  expect(wheel(renderAt(1), -40, 1000, { ctrlKey: true }).defaultPrevented).toBe(false);
  cleanup();
  expect(wheel(renderAt(1, { tall: false }), -40, 1000).defaultPrevented).toBe(false);
  expect(scrollTo).not.toHaveBeenCalled();
});
