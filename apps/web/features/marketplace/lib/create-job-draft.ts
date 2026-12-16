"use client";

/**
 * Post a Job drafts, kept in this browser only (localStorage), one per wallet,
 * so people can leave the form and come back. Nothing is sent to the server.
 *
 * - Restores only after mount (server and browser render the same first
 *   frame) and only into a form that is still empty, so it never overwrites
 *   what someone is typing.
 * - Never restores `fundEscrowNow`: putting money on hold is decided fresh.
 * - Attached files can't be stored; the form says so.
 * - Cleared as soon as a job is created.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import type { TCreateJobFormState, TCreateMilestoneFormState } from "@/features/marketplace/types";

const KEY_PREFIX = "highrable:post-job-draft:";
const VERSION = 1;

type TStoredDraft = {
  readonly v: number;
  readonly savedAt: number;
  readonly state: Omit<TCreateJobFormState, "fundEscrowNow">;
};

export function draftStorageKey(wallet: string | null | undefined): string {
  return `${KEY_PREFIX}${wallet?.trim() || "signed-out"}`;
}

const MILESTONE_TEXT_FIELDS = ["title", "description", "amount", "deadlineAt"] as const;

/** True when nothing worth keeping has been entered. */
export function isEmptyJobDraft(state: TCreateJobFormState): boolean {
  return (
    !state.title.trim() &&
    !state.description.trim() &&
    !state.budget.trim() &&
    !state.deadlineAt.trim() &&
    state.milestones.every((milestone) =>
      MILESTONE_TEXT_FIELDS.every((field) => !milestone[field].trim()),
    )
  );
}

const isString = (value: unknown): value is string => typeof value === "string";
const REVISION_POLICIES = new Set(["none", "fixed", "unlimited"]);
const JOB_TYPES = new Set(["micro_gig", "milestone_project"]);

function readMilestone(raw: unknown): TCreateMilestoneFormState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (
    !isString(value.id) ||
    !MILESTONE_TEXT_FIELDS.every((field) => isString(value[field])) ||
    !isString(value.revisionLimit) ||
    !REVISION_POLICIES.has(value.revisionPolicy as string)
  ) {
    return null;
  }
  return value as unknown as TCreateMilestoneFormState;
}

/**
 * Checks a stored draft field by field. Returns the fields to merge into the
 * form, or null when the draft is missing, old or malformed. The asset is
 * kept only if `isAssetAllowed` still accepts it.
 */
export function parseJobDraft(
  raw: string | null,
  isAssetAllowed: (asset: string) => boolean,
): (Omit<TCreateJobFormState, "fundEscrowNow" | "asset"> & { asset?: string }) | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const draft = parsed as Partial<TStoredDraft>;
  if (draft?.v !== VERSION || typeof draft.state !== "object" || draft.state === null) return null;
  const state = draft.state as Record<string, unknown>;
  const textFields = ["title", "description", "budget", "deadlineAt", "revisionLimit"] as const;
  if (!textFields.every((field) => isString(state[field]))) return null;
  if (
    !JOB_TYPES.has(state.jobType as string) ||
    !REVISION_POLICIES.has(state.revisionPolicy as string)
  ) {
    return null;
  }
  if (!Array.isArray(state.milestones) || state.milestones.length === 0) return null;
  const milestones = state.milestones.map(readMilestone);
  if (milestones.some((milestone) => milestone === null)) return null;

  return {
    title: state.title as string,
    description: state.description as string,
    budget: state.budget as string,
    deadlineAt: state.deadlineAt as string,
    jobType: state.jobType as TCreateJobFormState["jobType"],
    revisionPolicy: state.revisionPolicy as TCreateJobFormState["revisionPolicy"],
    revisionLimit: state.revisionLimit as string,
    milestones: milestones as TCreateMilestoneFormState[],
    asset: isString(state.asset) && isAssetAllowed(state.asset) ? state.asset : undefined,
  };
}

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

interface IUseCreateJobDraftArgs {
  readonly wallet: string | null | undefined;
  readonly formState: TCreateJobFormState;
  readonly setFormState: (update: (current: TCreateJobFormState) => TCreateJobFormState) => void;
  readonly isAssetAllowed: (asset: string) => boolean;
}

export function useCreateJobDraft({
  wallet,
  formState,
  setFormState,
  isAssetAllowed,
}: IUseCreateJobDraftArgs) {
  const key = draftStorageKey(wallet);
  const [restoredKey, setRestoredKey] = useState<string | null>(null);
  const [wasRestored, setWasRestored] = useState(false);
  const formRef = useRef(formState);
  const assetCheckRef = useRef(isAssetAllowed);
  // Keep the latest values for the restore effect without re-running it.
  useEffect(() => {
    formRef.current = formState;
    assetCheckRef.current = isAssetAllowed;
  });

  // Restore once per wallet, after mount, and only into an empty form.
  useEffect(() => {
    if (restoredKey === key) return;
    const draft = parseJobDraft(safeStorage()?.getItem(key) ?? null, assetCheckRef.current);
    if (draft && isEmptyJobDraft(formRef.current)) {
      const { asset, ...rest } = draft;
      setFormState((current) => ({
        ...current,
        ...rest,
        ...(asset ? { asset } : {}),
        fundEscrowNow: false,
      }));
      setWasRestored(true);
    }
    setRestoredKey(key);
  }, [key, restoredKey, setFormState]);

  // Save after every change once restore has run; an empty form removes the draft.
  useEffect(() => {
    if (restoredKey !== key) return;
    const storage = safeStorage();
    if (!storage) return;
    try {
      if (isEmptyJobDraft(formState)) {
        storage.removeItem(key);
        return;
      }
      const { fundEscrowNow: _skip, ...state } = formState;
      const stored: TStoredDraft = { v: VERSION, savedAt: Date.now(), state };
      storage.setItem(key, JSON.stringify(stored));
    } catch {
      // Storage can be full or blocked; the form still works without a draft.
    }
  }, [formState, key, restoredKey]);

  const clearDraft = useCallback(() => {
    try {
      safeStorage()?.removeItem(key);
    } catch {
      // Nothing to clear.
    }
    setWasRestored(false);
  }, [key]);

  return { clearDraft, wasRestored, hasDraft: !isEmptyJobDraft(formState) };
}
