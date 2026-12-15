"use client";

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import {
  PageLoadingState,
  ProfileAvatar,
  showErrorToast,
  showWarningToast,
  TermHint,
} from "@/features/common";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import { useAppMode, type TAppMode } from "@/features/mode";
import { useSocialSession, SocialSession } from "@/features/newsfeed/session";
import { useRegistryRegistration } from "@/features/onboarding/hooks/use-registry-registration";
import {
  TOnboardingFormSchema,
  type TOnboardingFormValues,
  type TSanitizedOnboardingFormValues,
} from "@/features/onboarding/types";
import {
  buildProfileIdentityMutationArgs,
  parseSkillsInput,
  validateAvatarFile,
} from "@/features/profile/lib/profile-identity-form";
import { api, type TConvexStorageId } from "@repo/convex-client";
import { Field } from "@repo/ui/components/highrable/core/field";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Steps } from "@repo/ui/components/highrable/core/steps";
import { TextInput } from "@repo/ui/components/highrable/forms/text-input";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { BriefcaseBusiness, Loader2, Search, Upload, Wallet, type LucideIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import * as React from "react";

import type { FunctionReturnType } from "convex/server";

const EMPTY_FORM_VALUES: TOnboardingFormValues = {
  firstName: "",
  middleName: "",
  lastName: "",
  publicHandle: "",
  coreSkills: [],
  discordHandle: "",
  xHandle: "",
  githubUsername: "",
  email: "",
};

type TDialogStep = "role" | "profile";
type TOnboardingTextField =
  | "firstName"
  | "lastName"
  | "publicHandle"
  | "email"
  | "middleName"
  | "discordHandle"
  | "xHandle"
  | "githubUsername";
type TFieldErrors = Partial<Record<TOnboardingTextField, string>>;
type TOnboardingState = FunctionReturnType<typeof api.users.queries.getOnboardingState>;

const FIELD_IDS: Record<TOnboardingTextField, string> = {
  firstName: "onboarding-first-name",
  lastName: "onboarding-last-name",
  publicHandle: "onboarding-username",
  email: "onboarding-email",
  middleName: "onboarding-middle-name",
  discordHandle: "onboarding-discord",
  xHandle: "onboarding-x",
  githubUsername: "onboarding-github",
};

const ONBOARDING_STEPS = [
  { id: "role", title: "Choose How You'll Start" },
  { id: "profile", title: "Your Profile" },
] as const;

function getRoleDestination(role: TAppMode): string {
  return role === "client" ? "/dashboard?mode=client" : "/marketplace?mode=freelancer";
}

export function OnboardingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const walletIdentity = useHighrableWalletIdentity();
  const onboardingState = useQuery(
    api.users.queries.getOnboardingState,
    walletIdentity.walletAddress ? { walletAddress: walletIdentity.walletAddress } : "skip",
  );
  const nextPath = searchParams.get("next") ?? "/dashboard";
  const safeNextPath =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/dashboard";
  const isAdmin = onboardingState?.user?.role === "admin";
  const isComplete = Boolean(onboardingState?.isComplete || isAdmin);
  const isLoading = walletIdentity.isConnected && onboardingState === undefined;
  const [hasStartedIncomplete, setHasStartedIncomplete] = useState(false);

  useEffect(() => {
    if (!isLoading && walletIdentity.isConnected && onboardingState && !isComplete) {
      setHasStartedIncomplete(true);
    }
  }, [isComplete, isLoading, onboardingState, walletIdentity.isConnected]);

  useEffect(() => {
    if (!isComplete) return;
    const role = onboardingState?.user?.role;
    const destination =
      hasStartedIncomplete && (role === "client" || role === "freelancer")
        ? getRoleDestination(role)
        : safeNextPath;
    router.replace(destination);
  }, [hasStartedIncomplete, isComplete, onboardingState?.user?.role, router, safeNextPath]);

  if (!walletIdentity.isConnected) {
    return (
      <main className="mx-auto grid max-w-md justify-items-center gap-4 rounded-hr-lg border border-line bg-surface px-6 py-10 text-center">
        <IconTile icon={Wallet} tone="accent" size="lg" />
        <div className="grid gap-1.5">
          <h1 className="m-0 text-page-title text-ink">Create Your Account</h1>
          <p className="m-0 text-body text-ink-2">
            Connect a wallet or passkey account to choose how you want to use Highrable.
          </p>
        </div>
        <WalletConnectTrigger className="h-11 px-6" />
      </main>
    );
  }

  if (isLoading || isComplete || !onboardingState) {
    return <PageLoadingState label="onboarding" />;
  }

  return (
    <SocialSession>
      <OnboardingDialogs onboardingState={onboardingState} />
    </SocialSession>
  );
}

function OnboardingDialogs({ onboardingState }: { readonly onboardingState: TOnboardingState }) {
  const walletIdentity = useHighrableWalletIdentity();
  const { token, status: sessionStatus } = useSocialSession();
  const { setMode } = useAppMode();
  const generateUploadUrl = useMutation(api.attachments.generateUploadUrl);
  const saveProfileDraft = useMutation(api.users.saveProfileDraft);
  const savePrivateEmail = useMutation(api.users.savePrivateEmail);
  const registration = useRegistryRegistration();
  const emailQuery = useQuery(
    api.users.getPrivateEmail,
    token && walletIdentity.walletAddress
      ? { sessionToken: token, walletAddress: walletIdentity.walletAddress }
      : "skip",
  );
  const [values, setValues] = useState<TOnboardingFormValues>(EMPTY_FORM_VALUES);
  const [skillsInput, setSkillsInput] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<TFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<TAppMode | null>(null);
  const [dialogStep, setDialogStep] = useState<TDialogStep>("role");
  const [isDialogOpen, setIsDialogOpen] = useState(true);
  const [isPreparingProfile, setIsPreparingProfile] = useState(false);
  const [restoredWallet, setRestoredWallet] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const isBusy = isPreparingProfile || registration.isBusy;
  const isDraftReady = Boolean(
    token &&
    walletIdentity.walletAddress &&
    onboardingState.exists &&
    emailQuery !== undefined &&
    restoredWallet === walletIdentity.walletAddress,
  );

  useEffect(() => {
    if (!walletIdentity.walletAddress) {
      setRestoredWallet(null);
      return;
    }
    if (!token) {
      return;
    }
    if (
      !onboardingState.exists ||
      emailQuery === undefined ||
      restoredWallet === walletIdentity.walletAddress
    ) {
      return;
    }

    const user = onboardingState.user;
    const restoredRole = user?.role === "client" || user?.role === "freelancer" ? user.role : null;
    const coreSkills = user?.coreSkills ?? user?.skills ?? [];
    setValues({
      firstName: user?.firstName ?? "",
      middleName: user?.middleName ?? "",
      lastName: user?.lastName ?? "",
      publicHandle: user?.publicHandle ?? "",
      coreSkills,
      discordHandle: user?.discordHandle ?? "",
      xHandle: user?.xHandle ?? "",
      githubUsername: user?.githubUsername ?? "",
      email: emailQuery ?? "",
    });
    setSkillsInput(coreSkills.join(", "));
    setAvatarFile(null);
    setAvatarError(null);
    setFormError(null);
    setFieldErrors({});
    setSelectedRole(restoredRole);
    setDialogStep(restoredRole ? "profile" : "role");
    if (restoredRole) setMode(restoredRole);
    registration.clearError();
    setRestoredWallet(walletIdentity.walletAddress);
  }, [
    emailQuery,
    onboardingState,
    registration.clearError,
    restoredWallet,
    setMode,
    token,
    walletIdentity.walletAddress,
  ]);

  useEffect(() => {
    if (!avatarFile) return;
    const objectUrl = URL.createObjectURL(avatarFile);
    setAvatarPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [avatarFile]);

  const displayName = useMemo(
    () => [values.firstName, values.lastName].filter(Boolean).join(" "),
    [values.firstName, values.lastName],
  );

  function selectRole(role: TAppMode) {
    setSelectedRole(role);
    setMode(role);
    setDialogStep("profile");
    setIsDialogOpen(true);
  }

  function setField(field: TOnboardingTextField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(null);
    registration.clearError();
  }

  async function uploadAvatar(): Promise<TConvexStorageId | undefined> {
    if (!avatarFile || !walletIdentity.walletAddress) return undefined;

    const validationError = validateAvatarFile(avatarFile);
    if (validationError) throw new Error(validationError);

    const uploadUrl = await generateUploadUrl({
      walletAddress: walletIdentity.walletAddress,
      ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
      name: avatarFile.name,
      size: avatarFile.size,
      mimeType: avatarFile.type,
      type: "image",
    });
    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": avatarFile.type },
      body: avatarFile,
    });
    if (!response.ok) throw new Error("Photo upload failed. Try again.");
    const body = (await response.json()) as { storageId: TConvexStorageId };
    return body.storageId;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    setFormError(null);
    setFieldErrors({});
    registration.clearError();

    if (!walletIdentity.walletAddress || !token) {
      const message = "Finish signing in with your wallet or passkey before saving your profile.";
      setFormError(message);
      showWarningToast(message);
      return;
    }
    if (!selectedRole) {
      const message = "Choose Client or Freelancer to continue.";
      setFormError(message);
      showWarningToast(message);
      return;
    }
    if (avatarError) {
      setFormError(avatarError);
      showWarningToast(avatarError);
      return;
    }

    const parsed = TOnboardingFormSchema.safeParse({
      ...values,
      coreSkills: parseSkillsInput(skillsInput),
    });
    if (!parsed.success) {
      const nextErrors: TFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && field in FIELD_IDS) {
          const textField = field as TOnboardingTextField;
          nextErrors[textField] ??= issue.message;
        }
      }
      setFieldErrors(nextErrors);
      const firstInvalidField = Object.keys(nextErrors)[0] as TOnboardingTextField | undefined;
      if (firstInvalidField) {
        document.getElementById(FIELD_IDS[firstInvalidField])?.focus();
      }
      const message = Object.values(nextErrors)[0] ?? "Check your account details.";
      setFormError(message);
      showWarningToast(message);
      return;
    }

    setIsPreparingProfile(true);
    try {
      const profileDraft = buildProfileIdentityMutationArgs(
        parsed.data as TSanitizedOnboardingFormValues,
        undefined,
      );
      const profileDraftWithRole = { ...profileDraft, role: selectedRole };
      await savePrivateEmail({
        sessionToken: token,
        walletAddress: walletIdentity.walletAddress,
        email: parsed.data.email,
      });
      await saveProfileDraft({
        walletAddress: walletIdentity.walletAddress,
        ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
        ...profileDraftWithRole,
      });
      const avatarStorageId = await uploadAvatar();
      await registration.register({
        profileDraft: {
          ...buildProfileIdentityMutationArgs(
            parsed.data as TSanitizedOnboardingFormValues,
            avatarStorageId,
          ),
          role: selectedRole,
        },
        completeOnboarding: true,
      });
    } catch (caughtError) {
      const message = getReadableErrorMessage(
        caughtError,
        "Couldn't finish setting up your account. Try again.",
      );
      setFormError(message);
      showErrorToast(message);
    } finally {
      setIsPreparingProfile(false);
    }
  }

  function collectRegistrationCheck() {
    setFormError(null);
    setFieldErrors({});
    void registration.checkRegistration({ completeOnboarding: true });
  }

  function handleDialogOpenChange(open: boolean) {
    if (!open && isBusy) return;
    setIsDialogOpen(open);
  }

  const preparingNotice = !isDraftReady ? (
    <Notice tone="info">
      {sessionStatus ?? <span role="status">Preparing your saved profile…</span>}
    </Notice>
  ) : null;
  const submitDisabled = isBusy || registration.isLoading || !isDraftReady;
  const submitLabel =
    isPreparingProfile && !registration.isBusy
      ? "Saving Profile"
      : registration.isBusy
        ? registration.stepLabel || "Working…"
        : "Save Profile and Finish";

  return (
    <main className="mx-auto max-w-3xl">
      {!isDialogOpen ? (
        <section
          className="grid justify-items-start gap-3 rounded-hr-lg border border-line bg-surface p-6"
          aria-labelledby="resume-onboarding-title"
        >
          <h1 id="resume-onboarding-title" className="m-0 text-section-title text-ink">
            Continue Account Setup
          </h1>
          <p className="m-0 text-body text-ink-2">
            Your details stay in this form while you pause.
          </p>
          <Button onClick={() => setIsDialogOpen(true)}>Continue Setup</Button>
        </section>
      ) : null}

      <Modal
        open={isDialogOpen}
        onOpenChange={handleDialogOpenChange}
        size="md"
        dismissible={!isBusy}
        title={dialogStep === "role" ? "How Will You Use Highrable?" : "Set Up Your Profile"}
        description={
          dialogStep === "role"
            ? "Choose where you want to start. You can switch modes later."
            : `${selectedRole === "client" ? "Client" : "Freelancer"} profile. You can update these details later.`
        }
        footer={
          dialogStep === "profile" ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => {
                  setDialogStep("role");
                  setFormError(null);
                  setFieldErrors({});
                }}
              >
                Back
              </Button>
              {registration.hasPendingTransaction ||
              registration.transaction?.status === "success" ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitDisabled}
                  onClick={collectRegistrationCheck}
                >
                  Check Registration
                </Button>
              ) : null}
              <Button
                type="submit"
                form="onboarding-profile-form"
                disabled={submitDisabled}
                aria-busy={isBusy || undefined}
              >
                {isBusy ? (
                  <Loader2
                    className="size-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : null}
                {submitLabel}
              </Button>
            </>
          ) : undefined
        }
      >
        <div className="grid gap-5">
          <Steps steps={ONBOARDING_STEPS} current={dialogStep} />
          {preparingNotice}

          {dialogStep === "role" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <RoleCard
                  icon={Search}
                  title="Freelancer"
                  description="Find work, send proposals, and get paid for your skills."
                  pressed={selectedRole === "freelancer"}
                  disabled={!isDraftReady}
                  onSelect={() => selectRole("freelancer")}
                />
                <RoleCard
                  icon={BriefcaseBusiness}
                  title="Client"
                  description="Post work, meet freelancers, and manage projects."
                  pressed={selectedRole === "client"}
                  disabled={!isDraftReady}
                  onSelect={() => selectRole("client")}
                />
              </div>
              <p className="m-0 text-caption text-ink-3">
                Your wallet or passkey stays connected for either role.
              </p>
            </>
          ) : (
            <form
              id="onboarding-profile-form"
              noValidate
              onSubmit={(event) => void handleSubmit(event)}
              className="grid gap-5"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First Name" id={FIELD_IDS.firstName} error={fieldErrors.firstName}>
                  <TextInput
                    autoComplete="given-name"
                    placeholder="e.g. Ada"
                    maxLength={60}
                    required
                    value={values.firstName}
                    onChange={(event) => setField("firstName", event.target.value)}
                    className="max-sm:text-base"
                  />
                </Field>
                <Field label="Last Name" id={FIELD_IDS.lastName} error={fieldErrors.lastName}>
                  <TextInput
                    autoComplete="family-name"
                    placeholder="e.g. Lovelace"
                    maxLength={60}
                    required
                    value={values.lastName}
                    onChange={(event) => setField("lastName", event.target.value)}
                    className="max-sm:text-base"
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Username"
                  id={FIELD_IDS.publicHandle}
                  hint="3 to 32 characters. Use letters, numbers, underscores and hyphens."
                  error={fieldErrors.publicHandle}
                >
                  <TextInput
                    autoComplete="username"
                    placeholder="e.g. ada-lovelace"
                    maxLength={32}
                    required
                    value={values.publicHandle}
                    onChange={(event) => setField("publicHandle", event.target.value)}
                    className="max-sm:text-base"
                  />
                </Field>
                <Field
                  label="Email"
                  id={FIELD_IDS.email}
                  hint="Your email is private. It doesn't show on your public profile."
                  error={fieldErrors.email}
                >
                  <TextInput
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    maxLength={254}
                    required
                    value={values.email}
                    onChange={(event) => setField("email", event.target.value)}
                    className="max-sm:text-base"
                  />
                </Field>
              </div>

              <section aria-labelledby="onboarding-avatar-title" className="grid gap-2">
                <h3 id="onboarding-avatar-title" className="m-0 text-label text-ink">
                  Profile Photo <span className="font-normal text-ink-3">(optional)</span>
                </h3>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-sunken">
                    {avatarFile && avatarPreviewUrl ? (
                      <img
                        src={avatarPreviewUrl}
                        alt="New profile photo preview"
                        className="size-full object-cover"
                      />
                    ) : onboardingState.avatarUrl ? (
                      <ProfileAvatar
                        avatarUrl={onboardingState.avatarUrl}
                        displayName={displayName}
                        fallbackLabel="U"
                      />
                    ) : (
                      <span className="text-body-sm text-ink-3" aria-hidden="true">
                        {displayName.slice(0, 1).toUpperCase() || "?"}
                      </span>
                    )}
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <input
                      ref={avatarInputRef}
                      id="onboarding-avatar"
                      type="file"
                      aria-label="Profile photo upload"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        const error = file ? validateAvatarFile(file) : null;
                        setAvatarFile(error ? null : file);
                        setAvatarError(error);
                        if (error) showWarningToast(error);
                        else setFormError(null);
                        event.target.value = "";
                      }}
                    />
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => avatarInputRef.current?.click()}
                        aria-describedby="onboarding-avatar-help"
                      >
                        <Upload className="size-4" aria-hidden="true" />
                        {avatarFile ? "Choose Another Photo" : "Choose a Photo"}
                      </Button>
                    </div>
                    <p id="onboarding-avatar-help" className="m-0 text-caption text-ink-3">
                      JPEG, PNG, WebP, or GIF, up to 2 MB.
                      {avatarFile ? ` Selected: ${avatarFile.name}` : ""}
                    </p>
                    {avatarError ? (
                      <p role="alert" className="m-0 text-caption text-danger-text">
                        {avatarError}
                      </p>
                    ) : null}
                  </div>
                </div>
              </section>

              <Notice tone="neutral" role="note">
                When you finish, your wallet address and registration time are saved publicly on the{" "}
                <TermHint term="stellar">Stellar network</TermHint>. A small network fee may apply.
              </Notice>

              {registration.stepLabel ? (
                <p role="status" aria-live="polite" className="m-0 text-body-sm text-ink-2">
                  {registration.stepLabel}…
                </p>
              ) : null}
              {registration.configurationError ? (
                <Notice tone="warning" role="note">
                  {registration.configurationError}
                </Notice>
              ) : null}
              {(formError ?? registration.error) ? (
                <Notice tone="danger">{formError ?? registration.error}</Notice>
              ) : null}
            </form>
          )}
        </div>
      </Modal>
    </main>
  );
}

function RoleCard({
  icon,
  title,
  description,
  pressed,
  disabled,
  onSelect,
}: {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly description: string;
  readonly pressed: boolean;
  readonly disabled: boolean;
  readonly onSelect: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={pressed}
      onClick={onSelect}
      className={cn(
        "grid justify-items-start gap-3 rounded-hr-md border border-line-strong bg-surface p-5 text-left transition-colors",
        "hover:border-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        "aria-pressed:border-accent-text aria-pressed:bg-accent-soft aria-pressed:shadow-[inset_0_0_0_1px_var(--accent-text)]",
        "disabled:cursor-not-allowed disabled:opacity-50",
      )}
    >
      <IconTile icon={icon} tone="accent" />
      <span className="grid gap-1">
        <span className="text-card-title text-ink">{title}</span>
        <span className="text-body-sm text-ink-2">{description}</span>
      </span>
    </button>
  );
}
