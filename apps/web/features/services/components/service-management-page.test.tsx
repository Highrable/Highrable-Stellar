// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConvexError } from "convex/values";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const WALLET_A = "G" + "A".repeat(55);
const WALLET_B = "G" + "B".repeat(55);

const mocks = vi.hoisted(() => ({
  token: "token-a",
  identity: {
    walletAddress: "" as string | null,
    walletType: "external_wallet" as "external_wallet" | "passkey_smart_account" | null,
    isConnected: true,
  },
  listOwnedListings: vi.fn(),
  getOwnedListingForEdit: vi.fn(),
  createServiceListingDraft: vi.fn(),
  updateOwnedServiceListing: vi.fn(),
  publishOwnedServiceListing: vi.fn(),
  unpublishOwnedServiceListing: vi.fn(),
}));

vi.mock("@/features/newsfeed/session", () => ({
  SocialSession: ({ children }: { children: React.ReactNode }) => children,
  useSocialSession: () => ({
    token: mocks.token,
    viewer: null,
    status: mocks.token ? null : <p>Verifying your account…</p>,
  }),
}));

vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => mocks.identity,
}));

vi.mock("@/core/wallet/components/wallet-connect-trigger", () => ({
  WalletConnectTrigger: () => <button type="button">Connect wallet</button>,
}));

vi.mock("@repo/convex-client", () => ({
  api: {
    service_listings: {
      listOwnedListings: "listOwnedListings",
      getOwnedListingForEdit: "getOwnedListingForEdit",
      createServiceListingDraft: "createServiceListingDraft",
      updateOwnedServiceListing: "updateOwnedServiceListing",
      publishOwnedServiceListing: "publishOwnedServiceListing",
      unpublishOwnedServiceListing: "unpublishOwnedServiceListing",
    },
  },
}));

vi.mock("convex/react", () => ({
  useAction: (reference: string) =>
    reference === "listOwnedListings" ? mocks.listOwnedListings : mocks.getOwnedListingForEdit,
  useMutation: (reference: string) =>
    ({
      createServiceListingDraft: mocks.createServiceListingDraft,
      updateOwnedServiceListing: mocks.updateOwnedServiceListing,
      publishOwnedServiceListing: mocks.publishOwnedServiceListing,
      unpublishOwnedServiceListing: mocks.unpublishOwnedServiceListing,
    })[reference],
}));

vi.mock("@/features/common", () => ({
  ProductPageHero: ({
    title,
    description,
    actions,
  }: {
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
  }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
      {actions}
    </header>
  ),
}));

import { ServiceManagementPage } from "./service-management-page";

function row(id: string, title: string, overrides: Record<string, unknown> = {}) {
  return {
    _id: id,
    _creationTime: 1,
    ownerId: "user-1",
    title,
    description: "A detailed description of the service on offer.",
    category: "development",
    status: "draft",
    createdAt: Date.UTC(2026, 11, 1),
    updatedAt: Date.UTC(2026, 11, 10),
    ...overrides,
  };
}

function page(rows: unknown[], continueCursor = "cursor-end", isDone = true) {
  return { page: rows, continueCursor, isDone };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fillForm(values: { title?: string; category?: string; description?: string }) {
  if (values.title !== undefined) {
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: values.title } });
  }
  if (values.category !== undefined) {
    fireEvent.change(screen.getByLabelText(/^Category/), { target: { value: values.category } });
  }
  if (values.description !== undefined) {
    fireEvent.change(screen.getByLabelText(/^Description/), {
      target: { value: values.description },
    });
  }
}

function getRow(title: string) {
  const item = screen.getByRole("heading", { name: title }).closest("li");
  if (!item) throw new Error(`No row for ${title}`);
  return item;
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.token = "token-a";
  mocks.identity = { walletAddress: WALLET_A, walletType: "external_wallet", isConnected: true };
  mocks.listOwnedListings.mockReset();
  mocks.getOwnedListingForEdit.mockReset();
  mocks.createServiceListingDraft.mockReset();
  mocks.updateOwnedServiceListing.mockReset();
  mocks.publishOwnedServiceListing.mockReset();
  mocks.unpublishOwnedServiceListing.mockReset();
  mocks.listOwnedListings.mockResolvedValue(page([]));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ServiceManagementPage", () => {
  it("asks a signed-out visitor to connect without calling private actions", () => {
    mocks.identity = { walletAddress: null, walletType: null, isConnected: false };
    mocks.token = "";
    render(<ServiceManagementPage />);
    expect(screen.getByRole("heading", { name: "Manage Your Services" })).toBeTruthy();
    expect(mocks.listOwnedListings).not.toHaveBeenCalled();
  });

  it("shows the shared verification status and makes no private calls without a token", () => {
    mocks.token = "";
    render(<ServiceManagementPage />);
    expect(screen.getByText("Verifying your account…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Create Service" })).toBeNull();
    expect(mocks.listOwnedListings).not.toHaveBeenCalled();
    expect(mocks.getOwnedListingForEdit).not.toHaveBeenCalled();
  });

  it("loads the first page, appends with the continue cursor and retries a failed page", async () => {
    mocks.listOwnedListings
      .mockResolvedValueOnce(page([row("listing-1", "Soroban contract review")], "cursor-1", false))
      .mockRejectedValueOnce(new Error("The network is unavailable."))
      .mockResolvedValueOnce(page([row("listing-2", "Brand identity design")], "cursor-2", true));

    render(<ServiceManagementPage />);
    expect(await screen.findByText("Soroban contract review")).toBeTruthy();
    expect(mocks.listOwnedListings).toHaveBeenNthCalledWith(1, {
      sessionToken: "token-a",
      paginationOpts: { numItems: 20, cursor: null },
    });

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect((await screen.findByRole("alert")).textContent).toContain("The network is unavailable.");
    expect(mocks.listOwnedListings).toHaveBeenNthCalledWith(2, {
      sessionToken: "token-a",
      paginationOpts: { numItems: 20, cursor: "cursor-1" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Brand identity design")).toBeTruthy();
    expect(mocks.listOwnedListings).toHaveBeenNthCalledWith(3, {
      sessionToken: "token-a",
      paginationOpts: { numItems: 20, cursor: "cursor-1" },
    });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows a list error with Retry, and Retry fetches again", async () => {
    mocks.listOwnedListings
      .mockRejectedValueOnce(
        new ConvexError({ code: "FORBIDDEN", message: "Your session has expired." }),
      )
      .mockResolvedValueOnce(page([row("listing-1", "Soroban contract review")]));

    render(<ServiceManagementPage />);
    expect((await screen.findByRole("alert")).textContent).toContain("Your session has expired.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Soroban contract review")).toBeTruthy();
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(2);
    expect(mocks.listOwnedListings).toHaveBeenLastCalledWith({
      sessionToken: "token-a",
      paginationOpts: { numItems: 20, cursor: null },
    });
  });

  it("creates a draft with sanitized values, refreshes the list and confirms", async () => {
    mocks.createServiceListingDraft.mockResolvedValue("listing-new");
    render(<ServiceManagementPage />);
    expect(await screen.findByRole("heading", { name: "No Services Yet" })).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Create Service" })[0]!);
    mocks.listOwnedListings.mockResolvedValueOnce(page([row("listing-new", "Soroban audit")]));
    fillForm({
      title: "  Soroban   audit ",
      category: "development",
      description: "  I review Soroban contracts for common security issues.  ",
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));

    expect(await screen.findByText("Draft saved.")).toBeTruthy();
    expect(mocks.createServiceListingDraft).toHaveBeenCalledWith({
      sessionToken: "token-a",
      title: "Soroban audit",
      category: "development",
      description: "I review Soroban contracts for common security issues.",
    });
    expect(await screen.findByText("Soroban audit")).toBeTruthy();
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: "Save Draft" })).toBeNull();
  });

  it("loads a listing for edit and saves it with its listing ID", async () => {
    mocks.listOwnedListings.mockResolvedValue(page([row("listing-1", "Soroban contract review")]));
    mocks.getOwnedListingForEdit.mockResolvedValue(
      row("listing-1", "Soroban contract review", { category: "design" }),
    );
    mocks.updateOwnedServiceListing.mockResolvedValue("listing-1");

    render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Soroban contract review" }));
    await waitFor(() =>
      expect((screen.getByLabelText(/^Title/) as HTMLInputElement).value).toBe(
        "Soroban contract review",
      ),
    );
    expect(mocks.getOwnedListingForEdit).toHaveBeenCalledWith({
      sessionToken: "token-a",
      listingId: "listing-1",
    });
    expect((screen.getByLabelText(/^Category/) as HTMLSelectElement).value).toBe("design");

    fillForm({ title: "Soroban contract audit" });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(await screen.findByText("Changes saved.")).toBeTruthy();
    expect(mocks.updateOwnedServiceListing).toHaveBeenCalledWith({
      sessionToken: "token-a",
      listingId: "listing-1",
      title: "Soroban contract audit",
      category: "design",
      description: "A detailed description of the service on offer.",
    });
  });

  it("shows an unavailable notice and no form when the listing is not found", async () => {
    mocks.listOwnedListings.mockResolvedValue(page([row("listing-1", "Soroban contract review")]));
    mocks.getOwnedListingForEdit.mockResolvedValue(null);

    render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Soroban contract review" }));
    expect(await screen.findByText("This service isn't available")).toBeTruthy();
    expect(screen.queryByLabelText(/^Title/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("This service isn't available")).toBeNull();
  });

  it("keeps the typed input and shows the backend message when saving fails", async () => {
    mocks.createServiceListingDraft.mockRejectedValue(
      new ConvexError({
        code: "FORBIDDEN",
        message: "Complete onboarding before creating a service.",
      }),
    );
    render(<ServiceManagementPage />);
    await screen.findByRole("heading", { name: "No Services Yet" });

    fireEvent.click(screen.getAllByRole("button", { name: "Create Service" })[0]!);
    fillForm({
      title: "Soroban audit",
      category: "development",
      description: "I review Soroban contracts for common security issues.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));

    expect(await screen.findByText("Complete onboarding before creating a service.")).toBeTruthy();
    expect((screen.getByLabelText(/^Title/) as HTMLInputElement).value).toBe("Soroban audit");
    expect((screen.getByLabelText(/^Description/) as HTMLTextAreaElement).value).toBe(
      "I review Soroban contracts for common security issues.",
    );
    expect(screen.queryByText("Draft saved.")).toBeNull();
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(1);
  });

  it("never shows A's first page when it resolves after the switch to B", async () => {
    const pendingA = deferred<ReturnType<typeof page>>();
    mocks.listOwnedListings
      .mockReturnValueOnce(pendingA.promise)
      .mockResolvedValueOnce(page([row("listing-b1", "Account B listing")]));

    const { rerender } = render(<ServiceManagementPage />);
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(1);
    mocks.identity = { walletAddress: WALLET_B, walletType: "external_wallet", isConnected: true };
    mocks.token = "token-b";
    rerender(<ServiceManagementPage />);
    expect(await screen.findByText("Account B listing")).toBeTruthy();
    expect(mocks.listOwnedListings).toHaveBeenLastCalledWith({
      sessionToken: "token-b",
      paginationOpts: { numItems: 20, cursor: null },
    });

    await act(async () => {
      pendingA.resolve(page([row("listing-a1", "Account A listing")]));
      await pendingA.promise;
    });
    expect(screen.queryByText("Account A listing")).toBeNull();
    expect(screen.getByText("Account B listing")).toBeTruthy();
  });

  it("drops A's late load-more while B is still verifying", async () => {
    const pendingMore = deferred<ReturnType<typeof page>>();
    mocks.listOwnedListings
      .mockResolvedValueOnce(page([row("listing-a1", "Account A first")], "cursor-a", false))
      .mockReturnValueOnce(pendingMore.promise)
      .mockResolvedValueOnce(page([row("listing-b1", "Account B listing")]));

    const { rerender } = render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    mocks.identity = { walletAddress: WALLET_B, walletType: "external_wallet", isConnected: true };
    mocks.token = "";
    rerender(<ServiceManagementPage />);
    expect(screen.getByText("Verifying your account…")).toBeTruthy();

    await act(async () => {
      pendingMore.resolve(page([row("listing-a2", "Account A second")]));
      await pendingMore.promise;
    });
    mocks.token = "token-b";
    rerender(<ServiceManagementPage />);
    expect(await screen.findByText("Account B listing")).toBeTruthy();
    expect(screen.queryByText("Account A first")).toBeNull();
    expect(screen.queryByText("Account A second")).toBeNull();
    expect(mocks.listOwnedListings).toHaveBeenLastCalledWith({
      sessionToken: "token-b",
      paginationOpts: { numItems: 20, cursor: null },
    });
  });

  it("drops A's late refresh and clears A's editor after switching to B", async () => {
    const pendingA = deferred<ReturnType<typeof page>>();
    mocks.listOwnedListings
      .mockResolvedValueOnce(page([row("listing-a1", "Account A first")]))
      .mockReturnValueOnce(pendingA.promise)
      .mockResolvedValueOnce(page([row("listing-b1", "Account B listing")]));
    mocks.getOwnedListingForEdit.mockResolvedValue(row("listing-a1", "Account A first"));

    const { rerender } = render(<ServiceManagementPage />);
    // Open an editor for A, then start a refresh that will still be pending.
    fireEvent.click(await screen.findByRole("button", { name: "Edit Account A first" }));
    await waitFor(() => expect(screen.getByLabelText(/^Title/)).toBeTruthy());
    mocks.updateOwnedServiceListing.mockResolvedValue("listing-a1");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(mocks.listOwnedListings).toHaveBeenCalledTimes(2));

    // Switch accounts while A's refresh is still pending.
    mocks.identity = { walletAddress: WALLET_B, walletType: "external_wallet", isConnected: true };
    mocks.token = "token-b";
    rerender(<ServiceManagementPage />);

    expect(screen.queryByText("Account A first")).toBeNull();
    expect(screen.queryByText("Changes saved.")).toBeNull();
    expect(screen.queryByLabelText(/^Title/)).toBeNull();
    expect(await screen.findByText("Account B listing")).toBeTruthy();
    expect(mocks.listOwnedListings).toHaveBeenNthCalledWith(3, {
      sessionToken: "token-b",
      paginationOpts: { numItems: 20, cursor: null },
    });

    await act(async () => {
      pendingA.resolve(page([row("listing-a2", "Account A late")]));
      await pendingA.promise;
    });
    expect(screen.queryByText("Account A late")).toBeNull();
    expect(screen.getByText("Account B listing")).toBeTruthy();
  });

  it("clears A's editor on switch and ignores A's save that resolves under B", async () => {
    const pendingSave = deferred<string>();
    mocks.listOwnedListings
      .mockResolvedValueOnce(page([]))
      .mockResolvedValueOnce(page([row("listing-b1", "Account B listing")]));
    mocks.createServiceListingDraft.mockReturnValueOnce(pendingSave.promise);

    const { rerender } = render(<ServiceManagementPage />);
    await screen.findByRole("heading", { name: "No Services Yet" });
    fireEvent.click(screen.getAllByRole("button", { name: "Create Service" })[0]!);
    fillForm({
      title: "Soroban audit",
      category: "development",
      description: "I review Soroban contracts for common security issues.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));
    await waitFor(() => expect(mocks.createServiceListingDraft).toHaveBeenCalledTimes(1));

    mocks.identity = {
      walletAddress: WALLET_B,
      walletType: "passkey_smart_account",
      isConnected: true,
    };
    mocks.token = "token-b";
    rerender(<ServiceManagementPage />);
    expect(screen.queryByLabelText(/^Title/)).toBeNull();
    expect(await screen.findByText("Account B listing")).toBeTruthy();

    await act(async () => {
      pendingSave.resolve("listing-a-new");
      await pendingSave.promise;
    });
    expect(screen.queryByText("Draft saved.")).toBeNull();
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Create Service" })).toBeTruthy();
  });
});

describe("ServiceManagementPage publication", () => {
  it("publishes a draft, confirms it, and refreshes the list", async () => {
    mocks.listOwnedListings
      .mockResolvedValueOnce(page([row("listing-1", "Soroban contract review")]))
      .mockResolvedValueOnce(
        page([row("listing-1", "Soroban contract review", { status: "published" })]),
      );
    mocks.publishOwnedServiceListing.mockResolvedValue({
      listingId: "listing-1",
      status: "published",
    });

    render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Publish Soroban contract review" }));

    expect(
      await screen.findByText("\u201cSoroban contract review\u201d is published."),
    ).toBeTruthy();
    expect(mocks.publishOwnedServiceListing).toHaveBeenCalledWith({
      sessionToken: "token-a",
      listingId: "listing-1",
    });
    const listRow = getRow("Soroban contract review");
    expect(listRow.textContent).toContain("Published");
    expect(screen.getByRole("button", { name: "Unpublish Soroban contract review" })).toBeTruthy();
    await waitFor(() => expect(mocks.listOwnedListings).toHaveBeenCalledTimes(2));
    const links = screen.getAllByRole("link", { name: /^View / });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/marketplace/services/listing-1",
      "/marketplace/services/listing-1",
    ]);
  });

  it("unpublishes a listing back to drafts with a confirmation", async () => {
    mocks.listOwnedListings
      .mockResolvedValueOnce(
        page([row("listing-1", "Brand identity design", { status: "published" })]),
      )
      .mockResolvedValueOnce(page([row("listing-1", "Brand identity design")]));
    mocks.unpublishOwnedServiceListing.mockResolvedValue({
      listingId: "listing-1",
      status: "draft",
    });

    render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Unpublish Brand identity design" }));

    expect(
      await screen.findByText(
        "\u201cBrand identity design\u201d is back in drafts. Clients can no longer see it.",
      ),
    ).toBeTruthy();
    expect(mocks.unpublishOwnedServiceListing).toHaveBeenCalledWith({
      sessionToken: "token-a",
      listingId: "listing-1",
    });
    expect(screen.getByRole("button", { name: "Publish Brand identity design" })).toBeTruthy();
    expect(getRow("Brand identity design").textContent).toContain("Draft");
    expect(screen.queryByRole("link", { name: /^View / })).toBeNull();
  });

  it("shows a publish validation failure with an Edit service action", async () => {
    mocks.listOwnedListings.mockResolvedValue(page([row("listing-1", "Soroban contract review")]));
    mocks.publishOwnedServiceListing.mockRejectedValue(
      new ConvexError({
        code: "BAD_REQUEST",
        message: "Description must be 20 to 2,000 characters.",
      }),
    );
    mocks.getOwnedListingForEdit.mockResolvedValue(row("listing-1", "Soroban contract review"));

    render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Publish Soroban contract review" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Description must be 20 to 2,000 characters.");
    expect(getRow("Soroban contract review").textContent).toContain("Draft");
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Edit service" }));
    expect(mocks.getOwnedListingForEdit).toHaveBeenCalledWith({
      sessionToken: "token-a",
      listingId: "listing-1",
    });
    await waitFor(() =>
      expect((screen.getByLabelText(/^Title/) as HTMLInputElement).value).toBe(
        "Soroban contract review",
      ),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the fallback message for a generic failure and re-enables the buttons", async () => {
    mocks.listOwnedListings.mockResolvedValue(page([row("listing-1", "Soroban contract review")]));
    mocks.publishOwnedServiceListing.mockRejectedValue(new Error(""));

    render(<ServiceManagementPage />);
    const publish = await screen.findByRole("button", { name: "Publish Soroban contract review" });
    fireEvent.click(publish);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not publish this service. Try again.");
    expect(screen.queryByRole("button", { name: "Edit service" })).toBeNull();
    await waitFor(() => expect((publish as HTMLButtonElement).disabled).toBe(false));
  });

  it("allows one publication call at a time", async () => {
    const pending = deferred<{ listingId: string; status: "published" }>();
    mocks.listOwnedListings.mockResolvedValue(
      page([
        row("listing-1", "Soroban contract review"),
        row("listing-2", "Brand identity design"),
      ]),
    );
    mocks.publishOwnedServiceListing.mockReturnValueOnce(pending.promise);

    render(<ServiceManagementPage />);
    const publish = await screen.findByRole("button", { name: "Publish Soroban contract review" });
    fireEvent.click(publish);
    fireEvent.click(publish);

    expect(publish.getAttribute("aria-busy")).toBe("true");
    expect((publish as HTMLButtonElement).disabled).toBe(true);
    const other = screen.getByRole("button", { name: "Publish Brand identity design" });
    expect((other as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(other);
    expect(mocks.publishOwnedServiceListing).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ listingId: "listing-1", status: "published" });
      await pending.promise;
    });
    expect(
      await screen.findByText("\u201cSoroban contract review\u201d is published."),
    ).toBeTruthy();
  });

  it("drops A's publish result when it resolves after the switch to B", async () => {
    const pending = deferred<{ listingId: string; status: "published" }>();
    mocks.listOwnedListings
      .mockResolvedValueOnce(page([row("listing-a1", "Account A listing")]))
      .mockResolvedValueOnce(page([row("listing-b1", "Account B listing")]));
    mocks.publishOwnedServiceListing.mockReturnValueOnce(pending.promise);

    const { rerender } = render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Publish Account A listing" }));
    expect(mocks.publishOwnedServiceListing).toHaveBeenCalledTimes(1);

    mocks.identity = { walletAddress: WALLET_B, walletType: "external_wallet", isConnected: true };
    mocks.token = "token-b";
    rerender(<ServiceManagementPage />);
    expect(await screen.findByText("Account B listing")).toBeTruthy();
    const publishB = screen.getByRole("button", { name: "Publish Account B listing" });
    expect((publishB as HTMLButtonElement).disabled).toBe(false);

    await act(async () => {
      pending.resolve({ listingId: "listing-a1", status: "published" });
      await pending.promise;
    });
    expect(screen.queryByText(/is published/)).toBeNull();
    expect(getRow("Account B listing").textContent).toContain("Draft");
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(2);
  });
});

describe("ServiceManagementPage edit and publication regressions (C18)", () => {
  const DRAFT_ONE = row("listing-1", "Soroban contract review");
  const DRAFT_TWO = row("listing-2", "Brand identity design");

  function titleInput() {
    return screen.getByLabelText(/^Title/) as HTMLInputElement;
  }

  function saveButton() {
    return screen.getByRole("button", { name: "Save Changes" }) as HTMLButtonElement;
  }

  function publicationButtons() {
    return screen.getAllByRole("button", {
      name: /^(Publish|Unpublish) /,
    }) as HTMLButtonElement[];
  }

  async function openEditor(title: string, expectedTitle = title) {
    fireEvent.click(await screen.findByRole("button", { name: `Edit ${title}` }));
    await waitFor(() => expect(titleInput().value).toBe(expectedTitle));
  }

  it("keeps a published listing published after its fields are edited", async () => {
    mocks.listOwnedListings
      .mockResolvedValueOnce(
        page([row("listing-1", "Brand identity design", { status: "published" })]),
      )
      .mockResolvedValueOnce(
        page([row("listing-1", "Brand identity redesign", { status: "published" })]),
      );
    mocks.getOwnedListingForEdit.mockResolvedValue(
      row("listing-1", "Brand identity design", { status: "published", category: "design" }),
    );
    mocks.updateOwnedServiceListing.mockResolvedValue("listing-1");

    render(<ServiceManagementPage />);
    await openEditor("Brand identity design");
    fillForm({ title: "Brand identity redesign" });
    fireEvent.click(saveButton());

    expect(await screen.findByText("Changes saved.")).toBeTruthy();
    expect(mocks.updateOwnedServiceListing).toHaveBeenCalledTimes(1);
    const [args] = mocks.updateOwnedServiceListing.mock.calls[0]!;
    expect(Object.keys(args).sort()).toEqual([
      "category",
      "description",
      "listingId",
      "sessionToken",
      "title",
    ]);
    expect(args).toEqual({
      sessionToken: "token-a",
      listingId: "listing-1",
      title: "Brand identity redesign",
      category: "design",
      description: "A detailed description of the service on offer.",
    });

    expect(await screen.findByRole("heading", { name: "Brand identity redesign" })).toBeTruthy();
    const listRow = getRow("Brand identity redesign");
    expect(listRow.textContent).toContain("Published");
    expect(listRow.textContent).toContain("View listing");
    expect(screen.getByRole("button", { name: "Unpublish Brand identity redesign" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Publish / })).toBeNull();
    expect(mocks.publishOwnedServiceListing).not.toHaveBeenCalled();
    expect(mocks.unpublishOwnedServiceListing).not.toHaveBeenCalled();
  });

  it("locks the editor while a publication call is pending", async () => {
    const pending = deferred<{ listingId: string; status: "published" }>();
    mocks.listOwnedListings.mockResolvedValue(page([DRAFT_ONE, DRAFT_TWO]));
    mocks.getOwnedListingForEdit.mockResolvedValue(DRAFT_ONE);
    mocks.publishOwnedServiceListing.mockReturnValueOnce(pending.promise);
    mocks.updateOwnedServiceListing.mockResolvedValue("listing-1");

    render(<ServiceManagementPage />);
    await openEditor("Soroban contract review");
    fireEvent.click(screen.getByRole("button", { name: "Publish Brand identity design" }));

    expect(saveButton().disabled).toBe(true);
    expect(titleInput().disabled).toBe(true);
    expect((screen.getByLabelText(/^Category/) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText(/^Description/) as HTMLTextAreaElement).disabled).toBe(true);
    fireEvent.submit(saveButton().closest("form")!);
    expect(mocks.updateOwnedServiceListing).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve({ listingId: "listing-2", status: "published" });
      await pending.promise;
    });
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    expect(titleInput().value).toBe("Soroban contract review");

    fireEvent.click(saveButton());
    expect(await screen.findByText("Changes saved.")).toBeTruthy();
    expect(mocks.updateOwnedServiceListing).toHaveBeenCalledTimes(1);
    expect(mocks.updateOwnedServiceListing).toHaveBeenCalledWith(
      expect.objectContaining({ listingId: "listing-1" }),
    );
  });

  it("locks every publication control while a save is pending", async () => {
    const pendingSave = deferred<string>();
    mocks.listOwnedListings.mockResolvedValue(
      page([DRAFT_ONE, row("listing-2", "Brand identity design", { status: "published" })]),
    );
    mocks.getOwnedListingForEdit.mockResolvedValue(DRAFT_ONE);
    mocks.updateOwnedServiceListing.mockReturnValueOnce(pendingSave.promise);

    render(<ServiceManagementPage />);
    await openEditor("Soroban contract review");
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.updateOwnedServiceListing).toHaveBeenCalledTimes(1));

    const buttons = publicationButtons();
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Publish Soroban contract review",
      "Unpublish Brand identity design",
    ]);
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
      fireEvent.click(button);
    }
    expect(mocks.publishOwnedServiceListing).not.toHaveBeenCalled();
    expect(mocks.unpublishOwnedServiceListing).not.toHaveBeenCalled();

    await act(async () => {
      pendingSave.resolve("listing-1");
      await pendingSave.promise;
    });
    expect(await screen.findByText("Changes saved.")).toBeTruthy();
    await waitFor(() =>
      expect(publicationButtons().every((button) => !button.disabled)).toBe(true),
    );
  });

  it("keeps the row published when unpublishing fails, then recovers on retry", async () => {
    mocks.listOwnedListings
      .mockResolvedValueOnce(
        page([row("listing-1", "Brand identity design", { status: "published" })]),
      )
      .mockResolvedValueOnce(page([row("listing-1", "Brand identity design")]));
    mocks.unpublishOwnedServiceListing
      .mockRejectedValueOnce(new Error(""))
      .mockResolvedValueOnce({ listingId: "listing-1", status: "draft" });

    render(<ServiceManagementPage />);
    const unpublish = (await screen.findByRole("button", {
      name: "Unpublish Brand identity design",
    })) as HTMLButtonElement;
    fireEvent.click(unpublish);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not move this service back to drafts. Try again.");
    expect(screen.queryByRole("button", { name: "Edit service" })).toBeNull();
    expect(getRow("Brand identity design").textContent).toContain("Published");
    await waitFor(() => expect(unpublish.disabled).toBe(false));
    expect(mocks.listOwnedListings).toHaveBeenCalledTimes(1);

    fireEvent.click(unpublish);
    expect(
      await screen.findByText(
        "\u201cBrand identity design\u201d is back in drafts. Clients can no longer see it.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mocks.unpublishOwnedServiceListing).toHaveBeenCalledTimes(2);
    expect(getRow("Brand identity design").textContent).toContain("Draft");
  });

  it("offers Retry and Close when the edit load fails", async () => {
    mocks.listOwnedListings.mockResolvedValue(page([DRAFT_ONE]));
    const loadError = new ConvexError({ code: "FORBIDDEN", message: "Your session has expired." });
    mocks.getOwnedListingForEdit
      .mockRejectedValueOnce(loadError)
      .mockRejectedValueOnce(loadError)
      .mockResolvedValueOnce(DRAFT_ONE);

    render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Soroban contract review" }));
    expect(await screen.findByText("Couldn't load this service")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Your session has expired.");
    expect(screen.queryByLabelText(/^Title/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Couldn't load this service")).toBeNull();
    expect(screen.queryByRole("region", { name: "Service editor" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Edit Soroban contract review" }));
    expect(await screen.findByText("Couldn't load this service")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(titleInput().value).toBe("Soroban contract review"));
    expect(screen.queryByText("Couldn't load this service")).toBeNull();
    expect(mocks.getOwnedListingForEdit).toHaveBeenCalledTimes(3);
    expect(mocks.getOwnedListingForEdit).toHaveBeenLastCalledWith({
      sessionToken: "token-a",
      listingId: "listing-1",
    });
  });

  it("drops a stale edit load when the owner opens a different listing", async () => {
    const pendingFirst = deferred<ReturnType<typeof row>>();
    mocks.listOwnedListings.mockResolvedValue(page([DRAFT_ONE, DRAFT_TWO]));
    mocks.getOwnedListingForEdit
      .mockReturnValueOnce(pendingFirst.promise)
      .mockResolvedValueOnce(DRAFT_TWO);
    mocks.updateOwnedServiceListing.mockResolvedValue("listing-2");

    render(<ServiceManagementPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Soroban contract review" }));
    await openEditor("Brand identity design");

    await act(async () => {
      pendingFirst.resolve(DRAFT_ONE);
      await pendingFirst.promise;
    });
    expect(titleInput().value).toBe("Brand identity design");

    fireEvent.click(saveButton());
    expect(await screen.findByText("Changes saved.")).toBeTruthy();
    expect(mocks.updateOwnedServiceListing).toHaveBeenCalledTimes(1);
    expect(mocks.updateOwnedServiceListing).toHaveBeenCalledWith({
      sessionToken: "token-a",
      listingId: "listing-2",
      title: "Brand identity design",
      category: "development",
      description: "A detailed description of the service on offer.",
    });
  });
});
