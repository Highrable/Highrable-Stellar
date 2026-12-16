// @vitest-environment jsdom

import {
  draftStorageKey,
  isEmptyJobDraft,
  parseJobDraft,
  useCreateJobDraft,
} from "@/features/marketplace/lib/create-job-draft";
import { act, renderHook } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TCreateJobFormState } from "@/features/marketplace/types";

void React;

const ASSET = "CASSET";
const allowAll = () => true;

function emptyState(): TCreateJobFormState {
  return {
    title: "",
    description: "",
    budget: "",
    asset: ASSET,
    deadlineAt: "",
    fundEscrowNow: false,
    jobType: "micro_gig",
    revisionPolicy: "fixed",
    revisionLimit: "2",
    milestones: [
      {
        id: "initial",
        title: "",
        description: "",
        amount: "",
        deadlineAt: "",
        revisionPolicy: "fixed",
        revisionLimit: "2",
      },
    ],
  };
}

function stored(state: Partial<TCreateJobFormState>, v = 1) {
  const { fundEscrowNow: _skip, ...rest } = { ...emptyState(), ...state };
  return JSON.stringify({ v, savedAt: 1, state: rest });
}

function useHarness(wallet: string | null, initial: TCreateJobFormState = emptyState()) {
  const [formState, setFormState] = useState(initial);
  const draft = useCreateJobDraft({ wallet, formState, setFormState, isAssetAllowed: allowAll });
  return { formState, setFormState, ...draft };
}

// Node's own localStorage stub hides jsdom's, so use a simple in-memory one.
beforeEach(() => {
  const items = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("create job draft helpers", () => {
  it("keys drafts by wallet", () => {
    expect(draftStorageKey("GABC")).toBe("highrable:post-job-draft:GABC");
    expect(draftStorageKey(null)).toBe("highrable:post-job-draft:signed-out");
  });

  it("treats whitespace-only fields as empty", () => {
    expect(isEmptyJobDraft(emptyState())).toBe(true);
    expect(isEmptyJobDraft({ ...emptyState(), title: "  " })).toBe(true);
    expect(isEmptyJobDraft({ ...emptyState(), budget: "10" })).toBe(false);
  });

  it("rejects missing, broken, old or malformed drafts", () => {
    expect(parseJobDraft(null, allowAll)).toBeNull();
    expect(parseJobDraft("{nope", allowAll)).toBeNull();
    expect(parseJobDraft(stored({ title: "A" }, 0), allowAll)).toBeNull();
    expect(
      parseJobDraft(stored({ jobType: "other" as TCreateJobFormState["jobType"] }), allowAll),
    ).toBeNull();
  });

  it("drops an asset that is no longer allowed", () => {
    const parsed = parseJobDraft(stored({ title: "Logo" }), () => false);
    expect(parsed?.title).toBe("Logo");
    expect(parsed?.asset).toBeUndefined();
  });
});

describe("useCreateJobDraft", () => {
  it("restores a saved draft into an empty form, never with money on hold", () => {
    window.localStorage.setItem(
      draftStorageKey("GABC"),
      stored({ title: "Logo design", budget: "50", fundEscrowNow: true }),
    );
    const { result } = renderHook(() => useHarness("GABC"));
    expect(result.current.formState.title).toBe("Logo design");
    expect(result.current.formState.fundEscrowNow).toBe(false);
    expect(result.current.wasRestored).toBe(true);
  });

  it("does not overwrite a form that already has text", () => {
    window.localStorage.setItem(draftStorageKey("GABC"), stored({ title: "Old" }));
    const { result } = renderHook(() => useHarness("GABC", { ...emptyState(), title: "New" }));
    expect(result.current.formState.title).toBe("New");
    expect(result.current.wasRestored).toBe(false);
  });

  it("saves changes and clears the draft on request", () => {
    const key = draftStorageKey("GABC");
    const { result } = renderHook(() => useHarness("GABC"));
    act(() => result.current.setFormState((current) => ({ ...current, title: "Website copy" })));
    expect(window.localStorage.getItem(key)).toContain("Website copy");
    expect(window.localStorage.getItem(key)).not.toContain("fundEscrowNow");
    act(() => result.current.clearDraft());
    expect(window.localStorage.getItem(key)).toBeNull();
  });
});
