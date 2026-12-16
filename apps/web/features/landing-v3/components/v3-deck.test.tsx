import { cleanup, render, screen, within } from "@testing-library/react";
// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";

import {
  DECK_SECTIONS,
  FEATURE_SLIDES,
  HERO_CHIP,
  HERO_HEADLINE,
} from "../constants/landing-v3.constants";
import { V3Deck } from "./v3-deck";
import { V3Stage } from "./v3-stage";

vi.mock("@/features/landing-v3/components/landing-connect-button", () => ({
  LandingConnectButton: ({ label = "Login" }: { label?: string }) => (
    <button type="button">{label}</button>
  ),
}));

// The waves are a WebGL canvas, which jsdom can't draw.
vi.mock("@repo/ui/components/highrable/gradient-waves", () => ({ default: () => null }));

vi.mock("@repo/ui/components/highrable/theme-toggle", () => ({
  ThemeToggle: () => null,
}));

// jsdom has no IntersectionObserver; framer's whileInView and the section tracker need one.
class NoopIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
vi.stubGlobal("IntersectionObserver", NoopIntersectionObserver);

afterEach(cleanup);

function renderDeck() {
  return render(
    <V3Deck>
      <main>
        <V3Stage />
      </main>
    </V3Deck>,
  );
}

it("leads with the five-word promise and the Find Work / Post a Job actions", () => {
  renderDeck();

  expect(screen.getByRole("heading", { level: 1, name: HERO_HEADLINE })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Find Work" }).getAttribute("href")).toContain(
    "/marketplace",
  );
  expect(screen.getByRole("link", { name: "Post a Job" }).getAttribute("href")).toContain(
    "/post-job",
  );
});

it("puts the hero and every strength on one pinned stage with a snap point each", () => {
  renderDeck();

  const stage = screen.getByRole("region", { name: HERO_HEADLINE });
  expect(stage.querySelector("#top")?.getAttribute("data-deck-section")).toBe("top");
  for (const slide of FEATURE_SLIDES) {
    expect(within(stage).getByRole("heading", { level: 3, name: slide.headline })).toBeTruthy();
    expect(stage.querySelector(`#${slide.id}`)?.getAttribute("data-deck-section")).toBe(slide.id);
  }
  // One phone for the whole stage: it stays put while its screen changes.
  expect(within(stage).getAllByRole("img", { name: /Highrable app preview/ })).toHaveLength(1);
});

it("opens on the hero step, with the strengths hidden until scrolled to", () => {
  renderDeck();

  const stage = screen.getByRole("region", { name: HERO_HEADLINE });
  const hero = screen.getByRole("heading", { level: 1, name: HERO_HEADLINE });
  expect(hero.closest("[data-active]")?.getAttribute("data-active")).toBe("true");
  expect(within(stage).getByText(HERO_CHIP.detail)).toBeTruthy();

  const first = within(stage).getByRole("heading", { level: 3, name: FEATURE_SLIDES[0]!.headline });
  expect(first.closest("[data-active]")?.getAttribute("data-active")).toBe("false");
});

it("keeps how it works and the invitation on the stage, inert until reached", () => {
  renderDeck();

  const stage = screen.getByRole("region", { name: HERO_HEADLINE });
  for (const id of ["how-it-works", "join"]) {
    expect(stage.querySelector(`#${id}`)?.getAttribute("data-deck-section")).toBe(id);
  }
  // Inert content is hidden from the accessibility tree, so query the DOM directly.
  for (const titleId of ["how-it-works-title", "final-invitation-title"]) {
    const panel = stage.querySelector(`#${titleId}`)?.closest("[data-active]");
    expect(panel?.getAttribute("data-active")).toBe("false");
    expect(panel?.hasAttribute("inert")).toBe(true);
  }
});

it("lists every section in the rail and marks the first one current", () => {
  renderDeck();

  const rail = screen.getByRole("navigation", { name: "Page sections" });
  const links = within(rail).getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual(
    DECK_SECTIONS.map((section) => `#${section.id}`),
  );
  expect(links[0]!.getAttribute("aria-current")).toBe("true");
});
