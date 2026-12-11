"use client";

import { getRequiredEscrowActionConfig } from "@/core/config/stellar-contracts";
import { parseHumanAmount } from "@/core/stellar/amounts";
import { formatAssetLabel, shortenContractId } from "@/core/stellar/assets";
import { XlmToUsdcTopUpPanel } from "@/core/stellar/components/xlm-to-usdc-top-up-panel";
import { getTokenBalanceOnChain } from "@/core/stellar/escrow-contract";
import { toBytesN32Hash } from "@/core/stellar/hashes";
import { useStablecoinReadiness } from "@/core/stellar/hooks/use-stablecoin-readiness";
import {
  getEscrowAssetByContractId,
  getPrimaryEscrowAsset,
  getSupportedEscrowAssets,
  isSupportedEscrowAsset,
  parseEscrowAssetAmount,
  requireSupportedEscrowAsset,
} from "@/core/stellar/payment-assets";
import {
  hasStablecoinConfig,
  stablecoinConfig,
  validateStablecoinConfig,
} from "@/core/stellar/stablecoin-config";
import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { getWalletNetworkMismatchMessage, isWalletOnConfiguredNetwork } from "@/core/wallet/config";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { AttachmentUploader } from "@/features/attachments/components";
import {
  FormStepNav,
  FormStepPanel,
  FormStepTabs,
  sanitizeMultilineInput,
  sanitizeSingleLineInput,
  showErrorToast,
  showSuccessToast,
  showWarningToast,
  TermHint,
} from "@/features/common";
import {
  getLocalTimezoneLabel,
  parseDatetimeLocalValue,
  toDatetimeLocalValue,
  validateDeadlineTimestamp,
} from "@/features/deadlines";
import { EscrowActionProgress } from "@/features/marketplace/components/escrow-action-progress";
import { runAtomicOpenEscrowPosting } from "@/features/marketplace/lib/atomic-escrow-posting";
import { useCreateJobDraft } from "@/features/marketplace/lib/create-job-draft";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import {
  analyzeJobScamSignals,
  DISALLOWED_JOB_POST_MESSAGE,
} from "@/features/marketplace/lib/scam-signals";
import { api, type TConvexId } from "@repo/convex-client";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { HighrableV2IconNotice } from "@repo/ui/components/highrable/v2-marketing";
import { DateTimePicker } from "@repo/ui/components/ui-customs/date-time-picker";
import { Button } from "@repo/ui/components/ui/button";
import { Input as AppInput } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Switch as AppSwitch } from "@repo/ui/components/ui/switch";
import { Textarea as AppTextarea } from "@repo/ui/components/ui/textarea";
import { useMutation } from "convex/react";
import { Layers, Plus, Trash2, Zap } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";

import type { TDraftAttachment } from "@/features/attachments/types";
import type { IFormStep } from "@/features/common";
import type {
  TCreateJobFormErrors,
  TCreateJobFormState,
  TCreateMilestoneFormState,
  TJobType,
  TMarketplaceEscrowProgress,
  TRevisionPolicy,
} from "@/features/marketplace/types";

const DEFAULT_STABLECOIN_ASSET = getPrimaryEscrowAsset().tokenContractId;
const MAX_HUMAN_BUDGET = 10_000_000;

const CREATE_JOB_SCHEMA = z.object({
  title: z
    .string()
    .transform(sanitizeSingleLineInput)
    .pipe(z.string().min(3, "Job title must be at least 3 characters."))
    .pipe(z.string().max(120, "Job title must be under 120 characters.")),
  description: z
    .string()
    .transform(sanitizeMultilineInput)
    .pipe(z.string().min(20, "Description must be at least 20 characters."))
    .pipe(z.string().max(4000, "Description must be under 4000 characters.")),
  budget: z
    .string()
    .transform(sanitizeSingleLineInput)
    .pipe(z.string().min(1, "Budget is required."))
    .transform((value) => parseHumanAmount(value))
    .transform((value) => Number(value))
    .refine((value) => Number.isFinite(value) && value > 0, {
      message: "Budget must be greater than zero.",
    })
    .refine((value) => value <= MAX_HUMAN_BUDGET, {
      message: "Budget exceeds the allowed range.",
    }),
  asset: z
    .string()
    .transform(sanitizeSingleLineInput)
    .pipe(z.string().min(3, "Payment currency is required."))
    .pipe(z.string().max(255, "Payment currency is too long.")),
  deadlineAt: z.string().transform(sanitizeSingleLineInput).optional(),
});

const CREATE_MILESTONE_SCHEMA = z.object({
  title: z
    .string()
    .transform(sanitizeSingleLineInput)
    .pipe(z.string().min(2, "Milestone title is required."))
    .pipe(z.string().max(120, "Milestone title must be under 120 characters.")),
  description: z
    .string()
    .transform(sanitizeMultilineInput)
    .pipe(z.string().max(1200, "Milestone description must be under 1200 characters.")),
  amount: z
    .string()
    .transform(sanitizeSingleLineInput)
    .pipe(z.string().min(1, "Milestone amount is required."))
    .transform((value) => Number(parseHumanAmount(value)))
    .refine((value) => Number.isFinite(value) && value > 0, {
      message: "Milestone amount must be greater than zero.",
    })
    .refine((value) => value <= MAX_HUMAN_BUDGET, {
      message: "Milestone amount exceeds the allowed range.",
    }),
  deadlineAt: z
    .string()
    .transform(sanitizeSingleLineInput)
    .pipe(z.string().min(1, "Milestone deadline is required.")),
});

type TCreateJobPayload = z.infer<typeof CREATE_JOB_SCHEMA>;
type TCreateMilestonePayload = z.infer<typeof CREATE_MILESTONE_SCHEMA>;
type TParsedMilestonePayload = TCreateMilestonePayload & {
  revisionPolicy: TRevisionPolicy;
  revisionLimit: string;
};

function createClientJobHash(): string {
  const uniqueId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return `job_${uniqueId}`;
}

function createClientRequestId(action: "create_escrow", jobId: string): string {
  const uniqueId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return `${action}:${jobId}:${uniqueId}`;
}

function createEmptyFormState(): TCreateJobFormState {
  return {
    title: "",
    description: "",
    budget: "",
    asset: DEFAULT_STABLECOIN_ASSET,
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

function createDraftMilestone(): TCreateMilestoneFormState {
  const uniqueId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return {
    id: uniqueId,
    title: "",
    description: "",
    amount: "",
    deadlineAt: "",
    revisionPolicy: "fixed",
    revisionLimit: "2",
  };
}

function parseRevisionPolicy(input: { revisionPolicy: TRevisionPolicy; revisionLimit: string }): {
  revisionPolicy: TRevisionPolicy;
  revisionLimit: number | null;
} {
  if (input.revisionPolicy === "none" || input.revisionPolicy === "unlimited") {
    return { revisionPolicy: input.revisionPolicy, revisionLimit: null };
  }

  const limit = Number.parseInt(input.revisionLimit.trim(), 10);
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) {
    throw new Error("Fixed revisions require a limit between 1 and 25.");
  }

  return { revisionPolicy: "fixed", revisionLimit: limit };
}

function hasPositiveBudget(value: string): boolean {
  try {
    const amount = Number(parseHumanAmount(value || "0"));
    return Number.isFinite(amount) && amount > 0;
  } catch {
    return false;
  }
}

// Step tabs

const CREATE_JOB_ID_PREFIX = "create-job";

const CREATE_JOB_STEPS: readonly IFormStep[] = [
  {
    id: "type",
    title: "Job Type",
    hint: "Choose whether this is one quick task or a bigger project.",
  },
  {
    id: "details",
    title: "Describe the Work",
    hint: "Tell freelancers what you need, so they can decide if it fits them.",
  },
  {
    id: "pay",
    title: "Budget and Payment",
    hint: "Set how much you will pay, when it is due, and in which currency.",
  },
  {
    id: "review",
    title: "Review and Post",
    hint: "Check everything, then decide how to secure the payment.",
  },
] as const;

/** Which step each validation error belongs to, so a failed submit can jump to the right tab. */
function getStepIndexForErrorKey(key: keyof TCreateJobFormErrors): number {
  switch (key) {
    case "title":
    case "description":
    case "revisionPolicy":
    case "revisionLimit":
      return 1;
    case "budget":
    case "asset":
    case "deadlineAt":
    case "milestones":
      return 2;
    default:
      return 3;
  }
}

function getErrorStepIndexes(errors: TCreateJobFormErrors): Set<number> {
  const indexes = new Set<number>();
  for (const key of Object.keys(errors) as (keyof TCreateJobFormErrors)[]) {
    if (errors[key]) {
      indexes.add(getStepIndexForErrorKey(key));
    }
  }
  return indexes;
}

// Sub-components

/** Thin labelled divider used as a section header */
function SectionDivider({ label, id }: { label: string; id?: string }) {
  return (
    <h3 id={id} className="mb-3 text-card-title text-ink">
      {label}
    </h3>
  );
}

function RevisionPolicyControls({
  idPrefix,
  revisionPolicy,
  revisionLimit,
  disabled,
  error,
  onPolicyChange,
  onLimitChange,
}: {
  idPrefix: string;
  revisionPolicy: TRevisionPolicy;
  revisionLimit: string;
  disabled?: boolean;
  error?: string;
  onPolicyChange: (policy: TRevisionPolicy) => void;
  onLimitChange: (limit: string) => void;
}) {
  const options: Array<{ value: TRevisionPolicy; label: string }> = [
    { value: "none", label: "No Revisions" },
    { value: "fixed", label: "Fixed Revisions" },
    { value: "unlimited", label: "Unlimited Revisions" },
  ];

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onPolicyChange(option.value)}
            className={`rounded-hr-md border px-4 py-2.5 text-left text-label transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60 ${
              revisionPolicy === option.value
                ? "border-(--accent-fill) bg-accent-fill font-semibold text-accent-on"
                : "border-line bg-surface text-ink-2 hover:border-line-strong"
            }`}
            aria-pressed={revisionPolicy === option.value}
          >
            {option.label}
          </button>
        ))}
      </div>
      {revisionPolicy === "fixed" ? (
        <div className="max-w-40">
          <Label htmlFor={`${idPrefix}-revision-limit`}>Revision Limit</Label>
          <AppInput
            id={`${idPrefix}-revision-limit`}
            type="number"
            min={1}
            max={25}
            step={1}
            value={revisionLimit}
            disabled={disabled}
            className="mt-1.5"
            onChange={(event) => onLimitChange(event.target.value)}
          />
        </div>
      ) : null}
      {revisionPolicy === "unlimited" ? (
        <Notice tone="warning" role="note">
          Unlimited revisions can delay completion. Use this only when both parties agree on a
          flexible review process.
        </Notice>
      ) : null}
      {error ? <p className="mt-1 text-body-sm text-danger-text">{error}</p> : null}
    </div>
  );
}

function buildCreateJobErrors(formState: TCreateJobFormState): TCreateJobFormErrors {
  const errors: TCreateJobFormErrors = {};
  const parsed = CREATE_JOB_SCHEMA.safeParse(formState);

  if (parsed.success) {
    const deadlineAt = parseDatetimeLocalValue(formState.deadlineAt);
    const deadlineError = validateDeadlineTimestamp(deadlineAt);
    if (deadlineError) {
      errors.deadlineAt = deadlineError;
    }
    return errors;
  }

  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (
      field === "title" ||
      field === "description" ||
      field === "budget" ||
      field === "asset" ||
      field === "deadlineAt"
    ) {
      if (!errors[field]) {
        errors[field] = issue.message;
      }
    }
  }

  return errors;
}

// Main component

export function CreateJobForm({ onCreated }: { onCreated: (jobId: string) => void }) {
  const { address, isConnected, signTransaction, walletState } = useWallet();
  const walletIdentity = useHighrableWalletIdentity();
  const createJob = useMutation(api.jobs.createJob);
  const createMilestoneProject = useMutation(api.milestones.createMilestoneProject);
  const attachFilesToParent = useMutation(api.attachments.attachFilesToParent);
  const createEscrowRecord = useMutation(api.escrows.createEscrowRecord);
  const createTransaction = useMutation(api.transactions.createTransaction);
  const updateTransactionStatus = useMutation(api.transactions.updateTransactionStatus);
  const stablecoinValidation = useMemo(() => validateStablecoinConfig(), []);
  const isStablecoinConfigured = useMemo(() => hasStablecoinConfig(), []);
  const supportedEscrowAssets = useMemo(() => getSupportedEscrowAssets(), []);
  const [formState, setFormState] = useState<TCreateJobFormState>(createEmptyFormState);
  const { clearDraft, wasRestored, hasDraft } = useCreateJobDraft({
    wallet: walletIdentity.walletAddress,
    formState,
    setFormState,
    isAssetAllowed: isSupportedEscrowAsset,
  });
  /** A job now exists, so its draft must not be offered again. */
  const finishCreated = (jobId: string) => {
    clearDraft();
    onCreated(jobId);
  };
  const startOver = () => {
    clearDraft();
    setFormState(createEmptyFormState());
    setDraftAttachments([]);
    setErrors({});
    setStepIndex(0);
  };
  const isSelectedEscrowAssetSupported = isSupportedEscrowAsset(formState.asset);
  const selectedEscrowAssetMeta = useMemo(
    () => getEscrowAssetByContractId(formState.asset),
    [formState.asset],
  );
  const [errors, setErrors] = useState<TCreateJobFormErrors>({});
  const [stepIndex, setStepIndex] = useState(0);
  const [draftAttachments, setDraftAttachments] = useState<TDraftAttachment[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitInProgressRef = useRef(false);
  const [escrowProgress, setEscrowProgress] = useState<TMarketplaceEscrowProgress | null>(null);
  const progressContextKey = `${walletIdentity.walletAddress ?? ""}:${walletIdentity.walletType ?? ""}:${walletIdentity.isConnected}:${walletIdentity.canSignEscrowTransactions}:${walletState.isTestnet}:${walletState.isFunded}:${walletState.canWriteContracts}`;
  const progressContextRef = useRef(progressContextKey);
  const progressGenerationRef = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (progressContextRef.current !== progressContextKey) {
      progressGenerationRef.current += 1;
    }
    progressContextRef.current = progressContextKey;
    setEscrowProgress(null);
  }, [progressContextKey]);
  const scamAnalysis = useMemo(
    () =>
      analyzeJobScamSignals({
        title: sanitizeSingleLineInput(formState.title),
        description: sanitizeMultilineInput(formState.description),
      }),
    [formState.description, formState.title],
  );

  const helperText = useMemo(() => {
    if (isStablecoinConfigured && stablecoinConfig.tokenContractId) {
      return `${stablecoinConfig.symbol} escrow is recommended because the job value stays stable (${shortenContractId(
        stablecoinConfig.tokenContractId,
      )}).`;
    }

    return "Enter the digital dollar token contract ID only if you need an off-chain draft before central config is set.";
  }, [isStablecoinConfigured]);

  const isMilestoneProject = formState.jobType === "milestone_project";
  const minimumDeadlineInputValue = toDatetimeLocalValue(Date.now() + 30 * 60 * 1000);
  const parsedMilestoneTotal = useMemo(() => {
    return formState.milestones.reduce((total, milestone) => {
      const amount = Number(parseHumanAmount(milestone.amount || "0"));
      return Number.isFinite(amount) ? total + amount : total;
    }, 0);
  }, [formState.milestones]);

  const budgetHelperText = isMilestoneProject
    ? "Project budget is calculated from milestone amounts."
    : "This amount will be held safely after the client pays.";
  const shouldShowStablecoinFundingReadiness =
    !isMilestoneProject &&
    hasPositiveBudget(formState.budget) &&
    selectedEscrowAssetMeta?.kind === "stablecoin" &&
    walletIdentity.isConnected &&
    walletIdentity.canSignEscrowTransactions &&
    (walletIdentity.walletType === "passkey_smart_account" ||
      isWalletOnConfiguredNetwork(walletState));
  const preFundReadiness = useStablecoinReadiness({
    walletAddress: walletIdentity.walletAddress,
    requiredAmount: formState.budget,
    tokenContractId: formState.asset || stablecoinConfig.tokenContractId,
    asset: selectedEscrowAssetMeta ?? undefined,
    enabled: shouldShowStablecoinFundingReadiness,
  });
  const shouldShowXlmToUsdcTopUp =
    !isMilestoneProject &&
    selectedEscrowAssetMeta?.kind === "stablecoin" &&
    shouldShowStablecoinFundingReadiness &&
    (preFundReadiness.hasSufficientBalance === false || preFundReadiness.error !== null);
  const xlmToUsdcMissingAmount = preFundReadiness.deficitDisplay ?? formState.budget;

  const updateField = (
    field: "title" | "description" | "budget" | "asset" | "deadlineAt",
    value: string,
  ) => {
    setFormState((currentValue) => ({ ...currentValue, [field]: value }));
    setErrors((currentValue) => ({ ...currentValue, [field]: undefined, submit: undefined }));
  };

  const clampDeadlineInputValue = (value: string): string => {
    const timestamp = parseDatetimeLocalValue(value);
    const minimumTimestamp = Date.now() + 30 * 60 * 1000;

    if (timestamp !== null && timestamp < minimumTimestamp) {
      return toDatetimeLocalValue(minimumTimestamp);
    }

    return value;
  };

  const updateJobType = (jobType: TJobType) => {
    setFormState((currentValue) => ({
      ...currentValue,
      jobType,
      fundEscrowNow: jobType === "milestone_project" ? false : currentValue.fundEscrowNow,
    }));
    setErrors({});
  };

  const updateRevisionPolicy = (revisionPolicy: TRevisionPolicy) => {
    setFormState((currentValue) => ({
      ...currentValue,
      revisionPolicy,
      revisionLimit: revisionPolicy === "fixed" ? currentValue.revisionLimit || "2" : "",
    }));
    setErrors((currentValue) => ({
      ...currentValue,
      revisionPolicy: undefined,
      revisionLimit: undefined,
      submit: undefined,
    }));
  };

  const updateRevisionLimit = (revisionLimit: string) => {
    setFormState((currentValue) => ({ ...currentValue, revisionLimit }));
    setErrors((currentValue) => ({ ...currentValue, revisionLimit: undefined, submit: undefined }));
  };

  const updateFundEscrowNow = (value: boolean) => {
    setFormState((currentValue) => ({ ...currentValue, fundEscrowNow: value }));
    setErrors((currentValue) => ({ ...currentValue, submit: undefined }));
  };

  const updateMilestone = (
    milestoneId: string,
    field: keyof Omit<TCreateMilestoneFormState, "id">,
    value: string,
  ) => {
    setFormState((currentValue) => ({
      ...currentValue,
      milestones: currentValue.milestones.map((milestone) =>
        milestone.id === milestoneId ? { ...milestone, [field]: value } : milestone,
      ),
    }));
    setErrors((currentValue) => ({ ...currentValue, milestones: undefined, submit: undefined }));
  };

  const updateMilestoneRevisionPolicy = (milestoneId: string, revisionPolicy: TRevisionPolicy) => {
    setFormState((currentValue) => ({
      ...currentValue,
      milestones: currentValue.milestones.map((milestone) =>
        milestone.id === milestoneId
          ? {
              ...milestone,
              revisionPolicy,
              revisionLimit: revisionPolicy === "fixed" ? milestone.revisionLimit || "2" : "",
            }
          : milestone,
      ),
    }));
    setErrors((currentValue) => ({ ...currentValue, milestones: undefined, submit: undefined }));
  };

  const addMilestone = () => {
    setFormState((currentValue) => ({
      ...currentValue,
      milestones: [...currentValue.milestones, createDraftMilestone()],
    }));
  };

  const removeMilestone = (milestoneId: string) => {
    setFormState((currentValue) => ({
      ...currentValue,
      milestones:
        currentValue.milestones.length > 1
          ? currentValue.milestones.filter((milestone) => milestone.id !== milestoneId)
          : currentValue.milestones,
    }));
  };

  const getFirstFormError = (formErrors: TCreateJobFormErrors): string | null => {
    return (
      Object.values(formErrors).find(
        (formError): formError is string =>
          typeof formError === "string" && formError.trim().length > 0,
      ) ?? null
    );
  };

  const setFormWarning = (formErrors: TCreateJobFormErrors) => {
    setErrors(formErrors);
    const errorSteps = [...getErrorStepIndexes(formErrors)].sort((a, b) => a - b);
    if (errorSteps.length > 0) {
      setStepIndex(errorSteps[0] ?? 0);
    }
    const firstError = getFirstFormError(formErrors);
    if (firstError) {
      showWarningToast(firstError);
    }
  };

  const parseMilestones = (): TParsedMilestonePayload[] | null => {
    const parsedMilestones: TParsedMilestonePayload[] = [];

    if (formState.milestones.length < 1) {
      setFormWarning({ milestones: "At least one milestone is required." });
      return null;
    }

    for (const [index, milestone] of formState.milestones.entries()) {
      const parsed = CREATE_MILESTONE_SCHEMA.safeParse(milestone);
      if (!parsed.success) {
        setFormWarning({
          milestones: `Milestone ${index + 1}: ${parsed.error.issues[0]?.message ?? "Invalid milestone."}`,
        });
        return null;
      }
      const deadlineAt = parseDatetimeLocalValue(parsed.data.deadlineAt);
      const deadlineError = validateDeadlineTimestamp(deadlineAt);
      if (deadlineError) {
        setFormWarning({ milestones: `Milestone ${index + 1}: ${deadlineError}` });
        return null;
      }
      const previousMilestone = parsedMilestones[index - 1];
      const previousDeadlineAt = previousMilestone
        ? parseDatetimeLocalValue(previousMilestone.deadlineAt)
        : null;
      if (previousDeadlineAt !== null && deadlineAt !== null && deadlineAt < previousDeadlineAt) {
        setFormWarning({
          milestones: `Milestone ${index + 1} cannot be due before Milestone ${index}.`,
        });
        return null;
      }
      try {
        parseRevisionPolicy({
          revisionPolicy: milestone.revisionPolicy,
          revisionLimit: milestone.revisionLimit,
        });
      } catch (error) {
        setFormWarning({
          milestones: `Milestone ${index + 1}: ${
            error instanceof Error ? error.message : "Invalid revision policy."
          }`,
        });
        return null;
      }
      parsedMilestones.push({
        ...parsed.data,
        revisionPolicy: milestone.revisionPolicy,
        revisionLimit: milestone.revisionLimit,
      });
    }

    const totalBudget = parsedMilestones.reduce((total, milestone) => total + milestone.amount, 0);
    if (totalBudget <= 0) {
      setFormWarning({ milestones: "Total project budget must be greater than zero." });
      return null;
    }

    return parsedMilestones;
  };

  const attachDraftAttachmentsToJob = async (jobId: string) => {
    if (!walletIdentity.walletAddress) {
      throw new Error("Connect your wallet to continue.");
    }

    const attachmentIds = draftAttachments
      .filter((attachment) => attachment.status === "ready")
      .map((attachment) => attachment.id as TConvexId<"attachments">);

    if (attachmentIds.length === 0) {
      return;
    }

    await attachFilesToParent({
      attachmentIds,
      walletAddress: walletIdentity.walletAddress,
      parentType: "job",
      parentId: jobId,
      visibility: "public",
    });
  };

  const attachDraftAttachmentsOrReport = async (jobId: string): Promise<boolean> => {
    try {
      await attachDraftAttachmentsToJob(jobId);
      return true;
    } catch (error) {
      const nextError = `Job was created, but attachments could not be linked. ${getReadableErrorMessage(
        error,
        "Please try attaching them again.",
      )}`;
      setErrors({
        submit: nextError,
      });
      showErrorToast(nextError);
      finishCreated(jobId);
      return false;
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitInProgressRef.current) {
      return;
    }

    if (!walletIdentity.isConnected || !walletIdentity.walletAddress) {
      setFormWarning({ submit: "Connect wallet to create a job." });
      return;
    }

    if (!isStablecoinConfigured && !formState.asset.trim()) {
      setFormWarning({
        asset:
          stablecoinValidation.message ??
          "Payment currency is required until digital dollar configuration is set.",
      });
      return;
    }

    const validationErrors = isMilestoneProject
      ? buildCreateJobErrors({
          ...formState,
          budget: String(parsedMilestoneTotal),
          deadlineAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        })
      : buildCreateJobErrors(formState);
    if (Object.keys(validationErrors).length > 0) {
      setFormWarning(validationErrors);
      return;
    }

    if (draftAttachments.some((attachment) => attachment.status === "uploading")) {
      setFormWarning({ submit: "Wait for attachment uploads to finish before creating the job." });
      return;
    }

    const failedAttachment = draftAttachments.find((attachment) => attachment.status === "failed");
    if (failedAttachment) {
      setFormWarning({
        submit: failedAttachment.error ?? "Remove failed attachments before creating the job.",
      });
      return;
    }

    submitInProgressRef.current = true;
    setIsSubmitting(true);
    setErrors({});
    setEscrowProgress(formState.fundEscrowNow ? "preparing" : null);
    const actionContextKey = progressContextRef.current;
    const actionProgressGeneration = progressGenerationRef.current;
    const reportEscrowProgress = (progress: TMarketplaceEscrowProgress | null) => {
      if (
        mountedRef.current &&
        progressContextRef.current === actionContextKey &&
        progressGenerationRef.current === actionProgressGeneration
      ) {
        setEscrowProgress(progress);
      }
    };

    try {
      const parsed = CREATE_JOB_SCHEMA.safeParse({
        ...formState,
        budget: isMilestoneProject ? String(parsedMilestoneTotal) : formState.budget,
      });
      if (!parsed.success) {
        setFormWarning(
          buildCreateJobErrors({
            ...formState,
            budget: isMilestoneProject ? String(parsedMilestoneTotal) : formState.budget,
          }),
        );
        setIsSubmitting(false);
        return;
      }
      const payload: TCreateJobPayload = parsed.data;
      const selectedEscrowAsset = requireSupportedEscrowAsset(payload.asset);
      const parsedScamAnalysis = analyzeJobScamSignals({
        title: payload.title,
        description: payload.description,
      });

      if (parsedScamAnalysis.isBlocked) {
        setFormWarning({ submit: DISALLOWED_JOB_POST_MESSAGE });
        setIsSubmitting(false);
        return;
      }

      if (isMilestoneProject) {
        const milestones = parseMilestones();
        if (!milestones) {
          setIsSubmitting(false);
          return;
        }

        const createdJobId = await createMilestoneProject({
          title: payload.title,
          description: payload.description,
          asset: payload.asset,
          clientWallet: walletIdentity.walletAddress,
          ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
          milestones: milestones.map((milestone) => ({
            title: milestone.title,
            ...(milestone.description ? { description: milestone.description } : {}),
            requiredOutput: milestone.description || milestone.title,
            amount: milestone.amount,
            deadlineAt: parseDatetimeLocalValue(milestone.deadlineAt)!,
            ...parseRevisionPolicy({
              revisionPolicy: milestone.revisionPolicy,
              revisionLimit: milestone.revisionLimit,
            }),
          })),
        });
        const attachmentsLinked = await attachDraftAttachmentsOrReport(createdJobId);
        if (!attachmentsLinked) {
          return;
        }

        setFormState({
          title: "",
          description: "",
          budget: "",
          asset: DEFAULT_STABLECOIN_ASSET,
          deadlineAt: "",
          fundEscrowNow: false,
          jobType: "micro_gig",
          revisionPolicy: "fixed",
          revisionLimit: "2",
          milestones: [createDraftMilestone()],
        });
        setDraftAttachments([]);
        showSuccessToast(`Job "${payload.title}" created.`);
        finishCreated(createdJobId);
        return;
      }

      const deadlineAt = parseDatetimeLocalValue(payload.deadlineAt ?? "");
      const deadlineError = validateDeadlineTimestamp(deadlineAt);
      if (deadlineError || deadlineAt === null) {
        setFormWarning({ deadlineAt: deadlineError ?? "Deadline is required." });
        setIsSubmitting(false);
        return;
      }

      let preFundingConfig: ReturnType<typeof getRequiredEscrowActionConfig> | null = null;
      const jobHash = createClientJobHash();
      let jobHashBytes: Uint8Array | null = null;

      if (formState.fundEscrowNow) {
        if (walletIdentity.walletType === "passkey_smart_account") {
          setFormWarning({
            submit:
              "Create the job with your passkey account, then create and fund payment hold from the payment hold action panel.",
          });
          setIsSubmitting(false);
          return;
        }

        if (!walletIdentity.canSignEscrowTransactions || !address || !isConnected) {
          setFormWarning({
            submit: "Connect a Stellar wallet before funding payment hold.",
          });
          setIsSubmitting(false);
          return;
        }

        if (!isWalletOnConfiguredNetwork(walletState)) {
          setFormWarning({
            submit: getWalletNetworkMismatchMessage("funding payment hold"),
          });
          setIsSubmitting(false);
          return;
        }

        if (walletState.isFunded === false) {
          setFormWarning({
            submit:
              "Add free test XLM to your account first. Use Fund Testnet Account in the wallet menu.",
          });
          setIsSubmitting(false);
          return;
        }

        if (walletState.canWriteContracts === false) {
          setFormWarning({
            submit: "This wallet can't approve payment hold actions right now.",
          });
          setIsSubmitting(false);
          return;
        }

        preFundingConfig = getRequiredEscrowActionConfig();

        const requiredBalance = parseEscrowAssetAmount(selectedEscrowAsset, payload.budget);
        const escrowTokenBalance = await getTokenBalanceOnChain({
          rpcUrl: preFundingConfig.rpcUrl,
          networkPassphrase: preFundingConfig.networkPassphrase,
          tokenContractId: selectedEscrowAsset.tokenContractId,
          sourceAddress: address,
          walletAddress: address,
        });

        if (escrowTokenBalance < requiredBalance) {
          setFormWarning({
            submit: `You do not have enough ${selectedEscrowAsset.symbol} to pre-fund this escrow.`,
          });
          setIsSubmitting(false);
          return;
        }

        jobHashBytes = await toBytesN32Hash(jobHash);
      }

      const createdJobId = await createJob({
        title: payload.title,
        description: payload.description,
        budget: payload.budget,
        asset: payload.asset,
        deadlineAt,
        clientWallet: walletIdentity.walletAddress,
        ...parseRevisionPolicy({
          revisionPolicy: formState.revisionPolicy,
          revisionLimit: formState.revisionLimit,
        }),
        ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
        jobHash,
      });
      const attachmentsLinked = await attachDraftAttachmentsOrReport(createdJobId);
      if (!attachmentsLinked) {
        return;
      }

      if (formState.fundEscrowNow && preFundingConfig && jobHashBytes) {
        const createEscrowRequestId = createClientRequestId("create_escrow", createdJobId);
        const outcome = await runAtomicOpenEscrowPosting({
          config: preFundingConfig,
          walletAddress: address!,
          jobId: createdJobId,
          clientRequestId: createEscrowRequestId,
          amount: payload.budget,
          asset: selectedEscrowAsset.tokenContractId,
          assetDecimals: selectedEscrowAsset.decimals,
          jobHash: jobHashBytes,
          signTransaction,
          createTransaction,
          updateTransactionStatus,
          createEscrowRecord,
          onProgress: reportEscrowProgress,
        });

        if (outcome.kind !== "success") {
          const nextError =
            outcome.kind === "recovery_failed"
              ? `Job was posted and Stellar confirmed the atomic escrow transaction, but the escrow ID could not be recovered. The local funded escrow record was not saved. Do not submit this transaction again. Transaction: ${outcome.txHash}. ${outcome.message}`
              : outcome.kind === "bookkeeping_failed"
                ? outcome.escrowRecordSaved
                  ? `Job was posted and escrow #${outcome.escrowId} was funded on Stellar, but transaction history could not be updated. Transaction: ${outcome.txHash}. ${outcome.message}`
                  : `Job was posted and escrow #${outcome.escrowId} was created and funded on Stellar, but the local escrow record could not be saved. Transaction: ${outcome.txHash}. ${outcome.message}`
                : outcome.kind === "pending"
                  ? `Job was posted, but the atomic escrow transaction is awaiting confirmation. Do not submit it again while its status is uncertain.${outcome.txHash ? ` Transaction: ${outcome.txHash}.` : ""} ${outcome.message}`
                  : `Job was posted, but atomic escrow creation and funding failed. No escrow was created by this transaction. You can create and fund escrow from the job page. ${outcome.message}`;
          setErrors({ submit: nextError });
          showErrorToast(nextError);
          finishCreated(createdJobId);
          return;
        }
      }

      setFormState({
        title: "",
        description: "",
        budget: "",
        asset: DEFAULT_STABLECOIN_ASSET,
        deadlineAt: "",
        fundEscrowNow: false,
        jobType: "micro_gig",
        revisionPolicy: "fixed",
        revisionLimit: "2",
        milestones: [createDraftMilestone()],
      });
      setDraftAttachments([]);
      showSuccessToast(`Job "${payload.title}" created.`);
      finishCreated(createdJobId);
    } catch (error) {
      const nextError = getReadableErrorMessage(error, "Couldn't create the job. Try again.");
      setErrors({ submit: nextError });
      showErrorToast(nextError);
    } finally {
      submitInProgressRef.current = false;
      setIsSubmitting(false);
      reportEscrowProgress(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-hr-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 sm:px-6">
        <p className="text-body-sm text-ink-2">
          You can go back and change any step before you post.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {!isStablecoinConfigured ? (
            <HighrableV2IconNotice
              label="Digital dollar configuration warning"
              tone="warning"
              message="The digital-dollar payment option is not set up yet. You can still post jobs, but holding the payment is switched off until it is configured."
            />
          ) : null}
          {walletIdentity.walletType === "passkey_smart_account" ? (
            <HighrableV2IconNotice
              label="passkey account connected"
              tone="success"
              message="Your passkey account is connected. After the job is created you will approve the payment hold with your passkey."
            />
          ) : null}
          {walletIdentity.walletType === "external_wallet" &&
          walletState.isTestnet &&
          walletState.isFunded === false ? (
            <HighrableV2IconNotice
              label="Funded account warning"
              tone="warning"
              message="You can post the job, but approving payments later needs a funded practice account (test XLM)."
            />
          ) : null}
        </div>
      </div>

      {/* Wallet gate */}
      {!walletIdentity.isConnected ? (
        <Notice
          tone="warning"
          className="mx-5 mt-5 sm:mx-6"
          action={<WalletConnectTrigger className="h-10 px-5" />}
        >
          Connect your wallet or passkey to post a job.
        </Notice>
      ) : null}

      <form
        onSubmit={(event) => void handleSubmit(event)}
        onKeyDown={(event) => {
          // Enter inside a text box should move forward, not post a half-finished job.
          if (
            event.key === "Enter" &&
            stepIndex < CREATE_JOB_STEPS.length - 1 &&
            event.target instanceof HTMLInputElement
          ) {
            event.preventDefault();
            setStepIndex((value) => Math.min(CREATE_JOB_STEPS.length - 1, value + 1));
          }
        }}
        className="space-y-8 p-5 sm:p-6"
        aria-busy={isSubmitting}
      >
        <FormStepTabs
          steps={CREATE_JOB_STEPS.map((step, index) => ({
            ...step,
            hasError: getErrorStepIndexes(errors).has(index),
          }))}
          activeIndex={stepIndex}
          onSelect={setStepIndex}
          idPrefix={CREATE_JOB_ID_PREFIX}
        />

        <FormStepPanel stepId="type" isActive={stepIndex === 0} idPrefix={CREATE_JOB_ID_PREFIX}>
          {/* ── Section: Work mode ── */}
          <section aria-labelledby="section-work-mode">
            <SectionDivider id="section-work-mode" label="What Kind of Job Is This?" />
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => updateJobType("micro_gig")}
                className={`flex items-start gap-3 rounded-hr-lg border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  formState.jobType === "micro_gig"
                    ? "border-(--accent-fill) bg-accent-soft ring-1 ring-(--accent-fill)"
                    : "border-line bg-surface hover:border-line-strong"
                }`}
                aria-pressed={formState.jobType === "micro_gig"}
              >
                <IconTile icon={Zap} tone="accent" />
                <div>
                  <span className="block text-card-title text-ink">Quick Job</span>
                  <span className="mt-0.5 block text-body-sm text-ink-2">
                    One task, one freelancer, one payment.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => updateJobType("milestone_project")}
                className={`flex items-start gap-3 rounded-hr-lg border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  formState.jobType === "milestone_project"
                    ? "border-(--accent-fill) bg-accent-soft ring-1 ring-(--accent-fill)"
                    : "border-line bg-surface hover:border-line-strong"
                }`}
                aria-pressed={formState.jobType === "milestone_project"}
              >
                <IconTile icon={Layers} tone="accent" />
                <div>
                  <span className="block text-card-title text-ink">Milestone Project</span>
                  <span className="mt-0.5 block text-body-sm text-ink-2">
                    A bigger project paid in milestones. Each milestone is paid when it is done.
                  </span>
                </div>
              </button>
            </div>
          </section>
        </FormStepPanel>

        <FormStepPanel stepId="details" isActive={stepIndex === 1} idPrefix={CREATE_JOB_ID_PREFIX}>
          {/* ── Section: Job details ── */}
          <section aria-labelledby="section-job-details">
            <SectionDivider id="section-job-details" label="Job Details" />
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="marketplace-job-title">Job Title</Label>
                <AppInput
                  id="marketplace-job-title"
                  value={formState.title}
                  onChange={(event) => updateField("title", event.target.value)}
                  maxLength={140}
                  placeholder="Build a responsive frontend with Stellar wallet integration"
                />
                {errors.title ? (
                  <p className="text-caption text-danger-text">{errors.title}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="marketplace-job-description">Description</Label>
                <AppTextarea
                  id="marketplace-job-description"
                  value={formState.description}
                  onChange={(event) => updateField("description", event.target.value)}
                  rows={5}
                  maxLength={4000}
                  placeholder="What needs to be done, what you expect to receive, and how you will decide it is finished"
                />
                {errors.description ? (
                  <p className="text-caption text-danger-text">{errors.description}</p>
                ) : null}
              </div>

              {scamAnalysis.signals.length > 0 ? (
                <div className="flex items-center gap-2">
                  <HighrableV2IconNotice
                    label={
                      scamAnalysis.isBlocked
                        ? "Blocked scam language"
                        : "Suspicious job language warning"
                    }
                    tone={scamAnalysis.isBlocked ? "danger" : "warning"}
                    message={
                      <span className="space-y-1">
                        <span className="block">
                          {scamAnalysis.isBlocked
                            ? DISALLOWED_JOB_POST_MESSAGE
                            : "This job post contains language that may look suspicious to freelancers."}
                        </span>
                        {scamAnalysis.signals.map((signal) => (
                          <span key={signal.type} className="block">
                            {signal.message}
                          </span>
                        ))}
                      </span>
                    }
                  />
                  <span className="text-caption text-ink-2">Review safety language</span>
                </div>
              ) : null}
            </div>
          </section>

          {/* ── Section: Revision policy (micro gig only) ── */}
          {!isMilestoneProject ? (
            <section aria-labelledby="section-revision-policy">
              <SectionDivider
                id="section-revision-policy"
                label="How Many Changes Can You Ask For?"
              />
              <RevisionPolicyControls
                idPrefix="micro-gig"
                revisionPolicy={formState.revisionPolicy}
                revisionLimit={formState.revisionLimit}
                disabled={isSubmitting}
                error={errors.revisionPolicy ?? errors.revisionLimit}
                onPolicyChange={updateRevisionPolicy}
                onLimitChange={updateRevisionLimit}
              />
            </section>
          ) : null}

          {/* ── Section: Attachments ── */}
          <section aria-labelledby="section-attachments">
            <SectionDivider id="section-attachments" label="Files (Optional)" />
            <AttachmentUploader
              value={draftAttachments}
              onChange={setDraftAttachments}
              disabled={isSubmitting}
            />
          </section>
        </FormStepPanel>

        <FormStepPanel stepId="pay" isActive={stepIndex === 2} idPrefix={CREATE_JOB_ID_PREFIX}>
          {/* ── Section: Budget & deadline ── */}
          {!isMilestoneProject ? (
            <section aria-labelledby="section-budget-deadline">
              <SectionDivider id="section-budget-deadline" label="How Much and by When?" />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="marketplace-job-budget">Budget</Label>
                  <AppInput
                    id="marketplace-job-budget"
                    type="text"
                    inputMode="decimal"
                    value={formState.budget}
                    onChange={(event) => updateField("budget", event.target.value)}
                    placeholder="500"
                  />
                  <p className="text-caption text-ink-2">{budgetHelperText}</p>
                  {errors.budget ? (
                    <p className="text-caption text-danger-text">{errors.budget}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="marketplace-job-deadline">Deadline</Label>
                  <DateTimePicker
                    id="marketplace-job-deadline"
                    min={minimumDeadlineInputValue}
                    value={formState.deadlineAt}
                    onValueChange={(value) =>
                      updateField("deadlineAt", clampDeadlineInputValue(value))
                    }
                  />
                  <p className="text-caption text-ink-2">
                    Shown in your local time ({getLocalTimezoneLabel()}).
                  </p>
                  {errors.deadlineAt ? (
                    <p className="text-caption text-danger-text">{errors.deadlineAt}</p>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          {/* ── Section: Payment asset ── */}
          <section aria-labelledby="section-payment-asset">
            <SectionDivider id="section-payment-asset" label="Payment Currency" />
            {isStablecoinConfigured ? (
              <div className="space-y-3">
                {supportedEscrowAssets.map((asset) => {
                  const isSelected = formState.asset === asset.tokenContractId;
                  const isDisabled = !asset.isConfigured;

                  return (
                    <div
                      key={asset.kind}
                      role="button"
                      tabIndex={isDisabled ? -1 : 0}
                      onClick={() => !isDisabled && updateField("asset", asset.tokenContractId)}
                      onKeyDown={(e) => {
                        if (!isDisabled && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          updateField("asset", asset.tokenContractId);
                        }
                      }}
                      className={`rounded-hr-lg border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        isDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                      } ${
                        isSelected
                          ? "border-(--accent-fill) bg-accent-soft ring-1 ring-(--accent-fill)"
                          : "border-line bg-surface hover:border-line-strong"
                      }`}
                      aria-pressed={isSelected}
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-card-title text-ink">{asset.displayName}</span>
                        {asset.isPrimary ? (
                          <StatusBadge tone="success">Recommended</StatusBadge>
                        ) : (
                          <StatusBadge>Advanced</StatusBadge>
                        )}
                        {asset.kind === "native_xlm" && asset.isConfigured ? (
                          <HighrableV2IconNotice
                            label="XLM value warning"
                            tone="warning"
                            message="This job is paid in XLM, whose price goes up and down. Its dollar value when paid out may differ from today."
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : null}
                      </span>
                      <span className="mt-1 block text-body-sm text-ink-2">
                        {asset.kind === "stablecoin"
                          ? "A digital dollar. The price stays steady, so nobody loses out. Recommended."
                          : asset.isConfigured
                            ? "Advanced. The value of the job can go up or down with the XLM price."
                            : "This currency is not available right now."}
                      </span>
                      {asset.tokenContractId ? (
                        <details className="mt-1" onClick={(event) => event.stopPropagation()}>
                          <summary className="cursor-pointer text-caption text-ink-3">
                            Technical Details
                          </summary>
                          <span className="mt-1 block font-mono text-xs break-all text-ink-3">
                            {asset.tokenContractId}
                          </span>
                        </details>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="marketplace-job-asset">Currency Code (Advanced)</Label>
                <AppInput
                  id="marketplace-job-asset"
                  value={formState.asset}
                  onChange={(event) => updateField("asset", event.target.value)}
                  maxLength={255}
                  placeholder="Paste the currency code provided by your team"
                />
              </div>
            )}
            <p className="mt-2 text-caption text-ink-2">{helperText}</p>
            {errors.asset ? (
              <p className="mt-1 text-caption text-danger-text">{errors.asset}</p>
            ) : null}
          </section>

          {shouldShowXlmToUsdcTopUp ? (
            <XlmToUsdcTopUpPanel
              walletAddress={walletIdentity.walletAddress}
              walletType={walletIdentity.walletType}
              missingUsdcAmount={xlmToUsdcMissingAmount}
              usdcBalance={preFundReadiness.balanceDisplay}
              jobAssetContractId={formState.asset || stablecoinConfig.tokenContractId}
              onRefreshBalance={preFundReadiness.refresh}
            />
          ) : null}

          {/* ── Section: Milestones (milestone project only) ── */}
          {isMilestoneProject ? (
            <section aria-labelledby="section-milestones">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 id="section-milestones" className="text-card-title text-ink">
                  Milestones
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  onClick={addMilestone}
                  className="w-full rounded-full font-semibold sm:w-auto"
                >
                  <Plus className="h-4 w-4" />
                  Add Milestone
                </Button>
              </div>

              <p className="mb-4 text-body-sm text-ink-2">
                Split the project into milestones. Each milestone has its own goal, deadline and
                payment. You pay for a milestone after freelancers apply to it.
              </p>

              <div className="space-y-4">
                {formState.milestones.map((milestone, index) => (
                  <div
                    key={milestone.id}
                    className="space-y-4 rounded-hr-lg border border-line bg-surface-sunken p-4"
                  >
                    {/* Milestone header */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-label font-semibold text-ink">
                        Milestone {index + 1}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={formState.milestones.length === 1}
                        onClick={() => removeMilestone(milestone.id)}
                        className="gap-1.5 rounded-full font-semibold text-danger-text hover:bg-danger-soft hover:text-danger-text"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </Button>
                    </div>

                    {/* Title + amount */}
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
                      <div className="space-y-1.5">
                        <Label htmlFor={`milestone-title-${milestone.id}`}>Title</Label>
                        <AppInput
                          id={`milestone-title-${milestone.id}`}
                          value={milestone.title}
                          maxLength={140}
                          onChange={(event) =>
                            updateMilestone(milestone.id, "title", event.target.value)
                          }
                          placeholder="Design landing page"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`milestone-amount-${milestone.id}`}>Amount</Label>
                        <AppInput
                          id={`milestone-amount-${milestone.id}`}
                          value={milestone.amount}
                          type="text"
                          inputMode="decimal"
                          onChange={(event) =>
                            updateMilestone(milestone.id, "amount", event.target.value)
                          }
                          placeholder="50"
                        />
                      </div>
                    </div>

                    {/* Description */}
                    <div className="space-y-1.5">
                      <Label htmlFor={`milestone-description-${milestone.id}`}>Description</Label>
                      <AppTextarea
                        id={`milestone-description-${milestone.id}`}
                        value={milestone.description}
                        rows={3}
                        maxLength={1200}
                        onChange={(event) =>
                          updateMilestone(milestone.id, "description", event.target.value)
                        }
                        placeholder="Deliverable details and acceptance criteria"
                      />
                    </div>

                    {/* Deadline */}
                    <div className="space-y-1.5">
                      <Label htmlFor={`milestone-deadline-${milestone.id}`}>Deadline</Label>
                      <DateTimePicker
                        id={`milestone-deadline-${milestone.id}`}
                        min={minimumDeadlineInputValue}
                        value={milestone.deadlineAt}
                        onValueChange={(value) =>
                          updateMilestone(
                            milestone.id,
                            "deadlineAt",
                            clampDeadlineInputValue(value),
                          )
                        }
                      />
                      <p className="text-caption text-ink-3">{getLocalTimezoneLabel()}</p>
                    </div>

                    {/* Revision policy */}
                    <div>
                      <p className="mb-3 text-label font-semibold text-ink">Revision Policy</p>
                      <RevisionPolicyControls
                        idPrefix={`milestone-${milestone.id}`}
                        revisionPolicy={milestone.revisionPolicy}
                        revisionLimit={milestone.revisionLimit}
                        disabled={isSubmitting}
                        onPolicyChange={(policy) =>
                          updateMilestoneRevisionPolicy(milestone.id, policy)
                        }
                        onLimitChange={(limit) =>
                          updateMilestone(milestone.id, "revisionLimit", limit)
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Milestone total */}
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 rounded-hr-md border border-line bg-surface px-4 py-3">
                <span className="text-label font-semibold text-ink">Total Project Budget</span>
                <span className="text-body font-bold text-ink tabular-nums">
                  {parsedMilestoneTotal.toLocaleString(undefined, { maximumFractionDigits: 7 })}{" "}
                  {formatAssetLabel(formState.asset)}
                </span>
              </div>

              {errors.milestones ? (
                <p className="mt-2 text-body-sm text-danger-text">{errors.milestones}</p>
              ) : null}
            </section>
          ) : null}
        </FormStepPanel>

        <FormStepPanel stepId="review" isActive={stepIndex === 3} idPrefix={CREATE_JOB_ID_PREFIX}>
          <section aria-labelledby="section-review-summary">
            <SectionDivider id="section-review-summary" label="Your Job at a Glance" />
            <dl className="grid gap-3 rounded-hr-md border border-line bg-surface-sunken p-4 text-body-sm sm:grid-cols-2">
              <div>
                <dt className="text-caption text-ink-2">Type</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {isMilestoneProject ? "Milestone Project" : "Quick Job"}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-2">Title</dt>
                <dd className="mt-0.5 font-semibold break-words text-ink">
                  {formState.title.trim() || "Not filled in yet"}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-2">Budget</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {isMilestoneProject
                    ? parsedMilestoneTotal.toLocaleString(undefined, { maximumFractionDigits: 7 })
                    : formState.budget.trim() || "Not filled in yet"}{" "}
                  {formatAssetLabel(formState.asset)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-2">Due</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {isMilestoneProject
                    ? `${formState.milestones.length} milestone${formState.milestones.length === 1 ? "" : "s"}, each with its own deadline`
                    : formState.deadlineAt || "Not filled in yet"}
                </dd>
              </div>
            </dl>
          </section>

          {/* ── Section: Escrow funding (micro gig only) ── */}
          {!isMilestoneProject ? (
            <section aria-labelledby="section-escrow">
              <SectionDivider id="section-escrow" label="Secure the Payment" />
              <div className="rounded-hr-md border border-line bg-surface-sunken p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex gap-1.5">
                      <Label
                        htmlFor="fund-escrow-now"
                        className="text-label font-semibold text-ink"
                      >
                        Put the Payment on Hold Now
                      </Label>
                      {walletIdentity.walletType === "passkey_smart_account" ? (
                        <HighrableV2IconNotice
                          label="Passkey payment hold funding notice"
                          tone="warning"
                          message="Passkey accounts create and fund payment hold after posting so role checks use the passkey account address consistently."
                        />
                      ) : (
                        <HighrableV2IconNotice
                          label="Payment Hold funding info"
                          tone="warning"
                          message="Setting the budget aside shows applicants you are serious and demonstrates commitment to applicants and secures the payment for the future freelancer."
                        />
                      )}
                    </div>
                    <p className="mt-1 text-body-sm text-ink-2">
                      Set the full budget aside in a safe holding account (
                      <TermHint term="escrow">payment hold</TermHint>) while freelancers apply. It
                      is only released to the freelancer when you approve their work.
                    </p>
                    {formState.fundEscrowNow ? (
                      <p className="mt-2 text-caption text-ink-2">
                        After the job is created, your wallet will ask you to approve one payment.
                      </p>
                    ) : null}
                  </div>
                  <AppSwitch
                    id="fund-escrow-now"
                    checked={formState.fundEscrowNow}
                    onCheckedChange={updateFundEscrowNow}
                    disabled={
                      !isSelectedEscrowAssetSupported ||
                      !walletIdentity.canSignEscrowTransactions ||
                      walletIdentity.walletType === "passkey_smart_account" ||
                      isSubmitting
                    }
                    aria-label="Put the payment on hold when posting this job"
                  />
                </div>
              </div>
            </section>
          ) : (
            <section aria-labelledby="section-escrow">
              <SectionDivider id="section-escrow" label="Secure the Payment" />
              <Notice tone="info" role="note">
                Project milestones are not paid upfront. You will choose a freelancer and secure the
                payment for each milestone separately after applications arrive.
              </Notice>
            </section>
          )}

          {/* Error summary */}
          {errors.submit ? <Notice tone="danger">{errors.submit}</Notice> : null}
        </FormStepPanel>

        {hasDraft ? (
          <p className="text-caption text-ink-2">
            Saved on this device.
            {draftAttachments.length > 0
              ? " Files aren't saved, so attach them again if you leave."
              : null}
            {wasRestored ? (
              <>
                {" "}
                <button
                  type="button"
                  onClick={startOver}
                  className="font-medium text-ink underline underline-offset-2"
                >
                  Start Over
                </button>
              </>
            ) : null}
          </p>
        ) : null}

        <FormStepNav
          activeIndex={stepIndex}
          stepCount={CREATE_JOB_STEPS.length}
          onBack={() => setStepIndex((value) => Math.max(0, value - 1))}
          onNext={() => setStepIndex((value) => Math.min(CREATE_JOB_STEPS.length - 1, value + 1))}
          finalAction={
            <div className="flex flex-wrap items-center justify-end gap-3">
              <EscrowActionProgress progress={escrowProgress} />
              <Button
                type="submit"
                disabled={isSubmitting || !walletIdentity.isConnected}
                className="rounded-full px-6 font-semibold"
              >
                {isSubmitting
                  ? formState.fundEscrowNow
                    ? "Posting and Funding..."
                    : "Submitting..."
                  : formState.fundEscrowNow
                    ? "Post Job and Secure Payment"
                    : isMilestoneProject
                      ? "Create Milestone Project"
                      : "Create Job"}
              </Button>
            </div>
          }
        />
      </form>
    </section>
  );
}
