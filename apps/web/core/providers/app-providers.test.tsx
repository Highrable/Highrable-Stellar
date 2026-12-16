import React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

import { AppProviders } from "./app-providers";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({}),
}));
vi.mock("@/core/debugger/highrable-debugger-visibility", () => ({
  isHighrableDebuggerEnabled: () => false,
}));

afterEach(() => vi.unstubAllGlobals());

it("renders the route body in the first HTML response before wallet restoration", () => {
  vi.stubGlobal("React", React);

  expect(
    renderToString(
      <AppProviders>
        <main>
          <h1>Marketplace</h1>
        </main>
      </AppProviders>,
    ),
  ).toContain("<main><h1>Marketplace</h1></main>");
});
