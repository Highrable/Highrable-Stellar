// @vitest-environment jsdom

import ServiceDetailError from "@/app/marketplace/services/[serviceId]/error";
import ServiceDetailRoute from "@/app/marketplace/services/[serviceId]/page";
import { api, type TGetPublishedServiceListingResult } from "@repo/convex-client";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => vi.fn<() => TGetPublishedServiceListingResult | undefined>());
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => ({ isConnected: false }),
}));
vi.mock("@/core/wallet/components/wallet-connect-trigger", () => ({
  WalletConnectTrigger: ({ label }: { label: string }) => <button type="button">{label}</button>,
}));
vi.mock("@/features/newsfeed/session", () => ({
  SocialSession: ({ children }: { children: React.ReactNode }) => children,
  useSocialSession: () => ({ token: "" }),
}));
vi.mock("convex/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("convex/react")>()),
  useQuery: query,
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
});

afterEach(() => {
  cleanup();
  query.mockReset();
  vi.unstubAllGlobals();
});

describe("public service detail route", () => {
  it("loads a direct guest link and removes the details after unpublishing", async () => {
    const serviceId = "listing-123";
    const params = Promise.resolve({ serviceId });
    const view = render(await ServiceDetailRoute({ params }));
    expect(screen.getByRole("status").textContent).toContain("Loading service");
    expect(query).toHaveBeenCalledWith(api.service_listings.getPublishedListing, {
      listingId: serviceId,
    });

    query.mockReturnValue({
      _id: serviceId as NonNullable<TGetPublishedServiceListingResult>["_id"],
      title: "Review your website",
      category: "development",
      description: "A written review of your website’s accessibility.",
      freelancer: { displayName: "Mia Reyes" },
    });
    view.rerender(await ServiceDetailRoute({ params }));
    expect(screen.getByRole("heading", { name: "Review your website" })).toBeTruthy();
    expect(screen.getByText("Development")).toBeTruthy();
    expect(screen.getByText(/A written review/)).toBeTruthy();
    expect(screen.getByText("Mia Reyes")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Request this service" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Open private discussion" })).toBeNull();

    query.mockReturnValue(null);
    view.rerender(await ServiceDetailRoute({ params }));
    expect(screen.getByRole("heading", { name: "Service Unavailable" })).toBeTruthy();
    expect(screen.queryByText("Mia Reyes")).toBeNull();
  });

  it("lets Convex normalize malformed IDs and uses the same unavailable state", async () => {
    query.mockReturnValue(null);
    render(await ServiceDetailRoute({ params: Promise.resolve({ serviceId: "bad id" }) }));
    expect(query).toHaveBeenCalledWith(api.service_listings.getPublishedListing, {
      listingId: "bad id",
    });
    expect(screen.getByRole("heading", { name: "Service Unavailable" })).toBeTruthy();
  });

  it("offers a retry for a failed query", () => {
    const reset = vi.fn();
    render(<ServiceDetailError reset={reset} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledOnce();
  });
});
