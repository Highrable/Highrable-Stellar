// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

import { HowItWorksContent } from "./v3-how-it-works";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("hydrates linked tabs and switches panels when the generated React IDs differ", () => {
  const content = <HowItWorksContent />;
  const container = document.body.appendChild(document.createElement("div"));
  // Give server-generated React IDs a different prefix from the hydrating root's.
  container.innerHTML = renderToString(content, { identifierPrefix: "server-" });
  const serverTab = within(container).getByRole("tab", { name: "I'm a freelancer" });
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

  render(content, { container, hydrate: true });

  const freelancerTab = screen.getByRole("tab", { name: "I'm a freelancer", selected: true });
  const hiringTab = screen.getByRole("tab", { name: "I'm hiring", selected: false });
  const freelancerPanel = screen.getByRole("tabpanel", { name: "I'm a freelancer" });
  expect(freelancerTab).toBe(serverTab);
  expect(freelancerTab.getAttribute("aria-controls")).toBe(freelancerPanel.id);
  expect(freelancerPanel.getAttribute("aria-labelledby")).toBe(freelancerTab.id);

  fireEvent.mouseDown(hiringTab, { button: 0, ctrlKey: false });

  const hiringPanel = screen.getByRole("tabpanel", { name: "I'm hiring" });
  expect(hiringTab.getAttribute("aria-selected")).toBe("true");
  expect(hiringTab.getAttribute("aria-controls")).toBe(hiringPanel.id);
  expect(hiringPanel.getAttribute("aria-labelledby")).toBe(hiringTab.id);
  expect(freelancerPanel.hidden).toBe(true);
  expect(consoleError).not.toHaveBeenCalled();
});
