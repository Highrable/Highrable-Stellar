"use client";

import { isWebAuthnSupported } from "@/core/passkeys/webauthn-support";
import { evaluateSmartAccountMainnetReadiness } from "@/core/stellar/mainnet-readiness";
import {
  assertSmartAccountConfigCanDeployCompatibleAccount,
  hasSmartAccountConfig,
  PasskeyConfigError,
  PasskeySmartAccountCompatibilityError,
  SMART_ACCOUNT_CONFIG_MISSING_MESSAGE,
} from "@/core/stellar/smart-account-config";
import {
  establishPasskeyWebSession,
  getPasskeyAssertion,
  requestPasskeyChallenge,
  verifyPasskey,
} from "@/core/wallet/auth/social-session-client";
import { api } from "@repo/convex-client";
import { useMutation } from "convex/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type * as SmartAccountRuntime from "@/core/stellar/smart-account-kit";
import type { IndexedContractSummary } from "smart-account-kit";

export type THighrableWalletType = "external_wallet" | "passkey_smart_account";
export type TActiveWalletMode = THighrableWalletType;

export type TPasskeySmartAccountState = {
  smartAccountAddress: string | null;
  credentialId: string | null;
  sessionStatus: "none" | "restored" | "created" | "reconnected";
  isPasskeyConnected: boolean;
  isCreating: boolean;
  isReconnecting: boolean;
  isRestoring: boolean;
  error: string | null;
  walletType: "passkey_smart_account";
};

type TPasskeySmartAccountContextValue = TPasskeySmartAccountState & {
  webSessionRevision: number;
  isSupported: boolean;
  hasConfig: boolean;
  activeWalletMode: TActiveWalletMode;
  discoveredContracts: readonly IndexedContractSummary[];
  isContractPickerOpen: boolean;
  createPasskeyAccount: () => Promise<string>;
  reconnectPasskeyAccount: () => Promise<string | null>;
  selectDiscoveredPasskeyContract: (contractId: string) => Promise<string | null>;
  dismissContractPicker: () => void;
  restorePasskeySession: () => Promise<string | null>;
  disconnectPasskeyAccount: () => Promise<void>;
  clearLocalPasskeySession: () => Promise<void>;
  clearPasskeyError: () => void;
  setActiveWalletMode: (mode: TActiveWalletMode) => void;
};

const PASSKEY_CANCELLED_PATTERNS = [
  "notallowed",
  "abort",
  "cancel",
  "timed out",
  "operation either timed out",
] as const;
const PASSKEY_USER_NAME_PREFIX = "hr";
const PASSKEY_USER_NAME_RANDOM_LENGTH = 8;

const DEFAULT_STATE: TPasskeySmartAccountState = {
  smartAccountAddress: null,
  credentialId: null,
  sessionStatus: "none",
  isPasskeyConnected: false,
  isCreating: false,
  isReconnecting: false,
  isRestoring: false,
  error: null,
  walletType: "passkey_smart_account",
};

const PasskeySmartAccountContext = createContext<TPasskeySmartAccountContextValue | null>(null);

let smartAccountRuntimePromise: Promise<typeof SmartAccountRuntime> | null = null;

async function loadSmartAccountRuntime(): Promise<typeof SmartAccountRuntime> {
  smartAccountRuntimePromise ??= import("@/core/stellar/smart-account-kit");
  return await smartAccountRuntimePromise;
}

async function clearPasskeyWebSession(): Promise<void> {
  await fetch("/api/newsfeed/session", { method: "DELETE", keepalive: true });
}

function getErrorMessage(error: unknown): string {
  if (error instanceof PasskeyConfigError) {
    return error.message;
  }

  if (error instanceof PasskeySmartAccountCompatibilityError) {
    return error.message;
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return error.trim();
  }

  return "Could not complete passkey smart account request.";
}

function isCancellationError(error: unknown): boolean {
  const message = getErrorMessage(error).toLowerCase();
  return PASSKEY_CANCELLED_PATTERNS.some((pattern) => message.includes(pattern));
}

function isIndexedDbClosingError(error: unknown): boolean {
  return getErrorMessage(error).toLowerCase().includes("database connection is closing");
}

function ensurePasskeyReady(): void {
  if (!isWebAuthnSupported()) {
    throw new Error("Browser does not support passkeys/WebAuthn.");
  }

  if (!hasSmartAccountConfig()) {
    throw new PasskeyConfigError();
  }

  assertSmartAccountConfigCanDeployCompatibleAccount();

  const readiness = evaluateSmartAccountMainnetReadiness();
  if (readiness.isMainnet && !readiness.capabilities.canCreatePasskeyAccount) {
    throw new Error(
      readiness.blockingIssues[0] ??
        "Mainnet passkey smart-account creation is blocked until readiness issues are resolved.",
    );
  }
}

function formatCreateError(error: unknown): string {
  if (isCancellationError(error)) {
    return "Passkey creation cancelled.";
  }

  const message = getErrorMessage(error);
  return message === SMART_ACCOUNT_CONFIG_MISSING_MESSAGE
    ? "Smart account configuration missing."
    : `Could not create smart account. ${message}`;
}

function formatReconnectError(error: unknown): string {
  if (isCancellationError(error)) {
    return "Passkey connection cancelled.";
  }

  const message = getErrorMessage(error);
  return message === SMART_ACCOUNT_CONFIG_MISSING_MESSAGE
    ? "Smart account configuration missing."
    : `Could not reconnect passkey smart account. ${message}`;
}

function createPasskeyUserName(): string {
  const randomId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replaceAll("-", "").slice(0, PASSKEY_USER_NAME_RANDOM_LENGTH)
      : Math.random()
          .toString(16)
          .slice(2, 2 + PASSKEY_USER_NAME_RANDOM_LENGTH);

  return `${PASSKEY_USER_NAME_PREFIX}-${randomId}`;
}

type PendingPasskey = {
  credentialId: string;
  proof?: Awaited<ReturnType<typeof getPasskeyAssertion>>;
};

function resetDiscoveredContracts(
  setDiscoveredContracts: React.Dispatch<React.SetStateAction<IndexedContractSummary[]>>,
  setPendingPasskey: React.Dispatch<React.SetStateAction<PendingPasskey | null>>,
  setIsContractPickerOpen: React.Dispatch<React.SetStateAction<boolean>>,
): void {
  setDiscoveredContracts([]);
  setPendingPasskey(null);
  setIsContractPickerOpen(false);
}

export function PasskeySmartAccountProvider({ children }: { readonly children: React.ReactNode }) {
  const [state, setState] = useState<TPasskeySmartAccountState>(DEFAULT_STATE);
  const [activeWalletMode, setActiveWalletMode] = useState<TActiveWalletMode>("external_wallet");
  const [discoveredContracts, setDiscoveredContracts] = useState<IndexedContractSummary[]>([]);
  const [pendingPasskey, setPendingPasskey] = useState<PendingPasskey | null>(null);
  const [webSessionRevision, setWebSessionRevision] = useState(0);
  const webSignIn = useRef<AbortController | null>(null);
  const beginWebSignIn = useCallback(() => {
    webSignIn.current?.abort();
    const controller = new AbortController();
    webSignIn.current = controller;
    return controller.signal;
  }, []);
  const [isContractPickerOpen, setIsContractPickerOpen] = useState(false);
  const restoreAttemptedRef = useRef(false);
  const recordWalletIdentity = useMutation(api.users.recordWalletIdentity);
  const [isSupported, setIsSupported] = useState(false);
  const hasConfig = hasSmartAccountConfig();

  const setConnectedState = useCallback(
    (input: {
      contractId: string;
      credentialId: string;
      sessionStatus: TPasskeySmartAccountState["sessionStatus"];
    }) => {
      setState((currentValue) => ({
        ...currentValue,
        smartAccountAddress: input.contractId,
        credentialId: input.credentialId,
        sessionStatus: input.sessionStatus,
        isPasskeyConnected: true,
        isCreating: false,
        isReconnecting: false,
        isRestoring: false,
        error: null,
      }));
      resetDiscoveredContracts(setDiscoveredContracts, setPendingPasskey, setIsContractPickerOpen);
      setActiveWalletMode("passkey_smart_account");
    },
    [],
  );

  const persistIdentity = useCallback(
    async (walletAddress: string) => {
      await recordWalletIdentity({
        walletAddress,
        walletType: "passkey_smart_account",
      });
    },
    [recordWalletIdentity],
  );

  const restorePasskeySession = useCallback(async (): Promise<string | null> => {
    if (!isWebAuthnSupported() || !hasConfig) {
      return null;
    }

    setState((currentValue) => ({ ...currentValue, isRestoring: true }));

    try {
      const { ensureConnectedPasskeyWalletShape, getSmartAccountKit } =
        await loadSmartAccountRuntime();
      const kit = getSmartAccountKit();
      const result = await kit.connectWallet();

      if (!result) {
        setState((currentValue) => ({ ...currentValue, isRestoring: false }));
        return null;
      }

      await ensureConnectedPasskeyWalletShape({
        kit,
        contractId: result.contractId,
        credentialId: result.credentialId,
      });

      setConnectedState({ ...result, sessionStatus: "restored" });
      return result.contractId;
    } catch (error) {
      const { getSmartAccountKit } = await loadSmartAccountRuntime();
      await getSmartAccountKit()
        .disconnect()
        .catch(() => undefined);
      setState((currentValue) => ({
        ...currentValue,
        isRestoring: false,
        error: isCancellationError(error)
          ? null
          : "Could not restore passkey session. Try reconnecting.",
      }));
      return null;
    }
  }, [hasConfig, setConnectedState]);

  const createPasskeyAccount = useCallback(async (): Promise<string> => {
    const signal = beginWebSignIn();
    try {
      ensurePasskeyReady();
      setState((currentValue) => ({ ...currentValue, isCreating: true, error: null }));

      const { ensureConnectedPasskeyWalletShape, getSmartAccountKit } =
        await loadSmartAccountRuntime();
      const kit = getSmartAccountKit();
      const result = await kit.createWallet("Highrable", createPasskeyUserName(), {
        autoSubmit: true,
        authenticatorSelection: {
          residentKey: "preferred",
          userVerification: "preferred",
        },
      });

      if (result.submitResult?.success !== true) {
        throw new Error(result.submitResult?.error ?? "Smart account deployment failed.");
      }

      await ensureConnectedPasskeyWalletShape({
        kit,
        contractId: result.contractId,
        credentialId: result.credentialId,
      });

      const session = await verifyPasskey(result.contractId, result.credentialId, signal).catch(
        () => null,
      );
      signal.throwIfAborted();
      if (session) setWebSessionRevision((revision) => revision + 1);
      setConnectedState({ ...result, sessionStatus: "created" });
      await persistIdentity(result.contractId);
      return result.contractId;
    } catch (error) {
      const message = formatCreateError(error);
      setState((currentValue) => ({
        ...currentValue,
        isCreating: false,
        error: message,
      }));
      throw new Error(message);
    }
  }, [beginWebSignIn, persistIdentity, setConnectedState]);

  const reconnectPasskeyAccount = useCallback(async (): Promise<string | null> => {
    const signal = beginWebSignIn();
    try {
      ensurePasskeyReady();
      setState((currentValue) => ({ ...currentValue, isReconnecting: true, error: null }));

      const {
        connectPasskeySmartAccount,
        discoverPasskeyContracts,
        getSmartAccountKit,
        resetSmartAccountKit,
      } = await loadSmartAccountRuntime();

      const challenge = await requestPasskeyChallenge(undefined, signal).catch(() => null);
      signal.throwIfAborted();
      const proof = challenge ? await getPasskeyAssertion(challenge, signal) : undefined;
      const { credentialId } =
        proof?.assertion ?? (await getSmartAccountKit().authenticatePasskey());

      const attemptReconnect = async () => {
        const kit = getSmartAccountKit();
        const { contracts, indexerUnavailable } = await discoverPasskeyContracts(kit, credentialId);
        signal.throwIfAborted();

        if (contracts && contracts.length > 1) {
          setDiscoveredContracts(contracts);
          setPendingPasskey({ credentialId, proof });
          setIsContractPickerOpen(true);
          return null;
        }

        return await connectPasskeySmartAccount(kit, {
          credentialId,
          contractId: contracts?.[0]?.contract_id,
          indexerUnavailable,
        });
      };

      let result;
      try {
        result = await attemptReconnect();
      } catch (error) {
        if (!isIndexedDbClosingError(error)) {
          throw error;
        }

        await resetSmartAccountKit();
        result = await attemptReconnect();
      }

      if (!result) {
        setState((currentValue) => ({ ...currentValue, isReconnecting: false }));
        return null;
      }

      const session = proof
        ? await establishPasskeyWebSession(result.contractId, proof, signal).catch(() => null)
        : null;
      signal.throwIfAborted();
      if (session) setWebSessionRevision((revision) => revision + 1);
      setConnectedState({ ...result, sessionStatus: "reconnected" });
      await persistIdentity(result.contractId);
      return result.contractId;
    } catch (error) {
      const message = formatReconnectError(error);
      setState((currentValue) => ({
        ...currentValue,
        isReconnecting: false,
        error: message,
      }));
      throw new Error(message);
    }
  }, [beginWebSignIn, persistIdentity, setConnectedState]);

  const selectDiscoveredPasskeyContract = useCallback(
    async (contractId: string): Promise<string | null> => {
      if (!pendingPasskey) {
        throw new Error("Select a passkey again before choosing a smart account.");
      }

      const signal = beginWebSignIn();
      try {
        ensurePasskeyReady();
        setState((currentValue) => ({ ...currentValue, isReconnecting: true, error: null }));

        const { ensureConnectedPasskeyWalletShape, getSmartAccountKit } =
          await loadSmartAccountRuntime();
        const result = await getSmartAccountKit().connectWallet({
          contractId,
          credentialId: pendingPasskey.credentialId,
          fresh: true,
        });

        if (!result) {
          setState((currentValue) => ({ ...currentValue, isReconnecting: false }));
          return null;
        }

        await ensureConnectedPasskeyWalletShape({
          contractId: result.contractId,
          credentialId: result.credentialId,
        });

        const session = pendingPasskey.proof
          ? await establishPasskeyWebSession(result.contractId, pendingPasskey.proof, signal).catch(
              () => null,
            )
          : null;
        signal.throwIfAborted();
        if (session) setWebSessionRevision((revision) => revision + 1);
        setConnectedState({ ...result, sessionStatus: "reconnected" });
        await persistIdentity(result.contractId);
        return result.contractId;
      } catch (error) {
        const message = formatReconnectError(error);
        setState((currentValue) => ({
          ...currentValue,
          isReconnecting: false,
          error: message,
        }));
        throw new Error(message);
      } finally {
        resetDiscoveredContracts(
          setDiscoveredContracts,
          setPendingPasskey,
          setIsContractPickerOpen,
        );
      }
    },
    [beginWebSignIn, pendingPasskey, persistIdentity, setConnectedState],
  );

  const dismissContractPicker = useCallback(() => {
    resetDiscoveredContracts(setDiscoveredContracts, setPendingPasskey, setIsContractPickerOpen);
  }, []);

  const disconnectPasskeyAccount = useCallback(async () => {
    webSignIn.current?.abort();
    const clearWebSession = clearPasskeyWebSession().catch(() => undefined);
    try {
      const { getSmartAccountKit } = await loadSmartAccountRuntime();
      await getSmartAccountKit().disconnect();
    } catch {
      // Local UI state should clear even if the SDK session was already gone.
    }

    dismissContractPicker();
    setState(DEFAULT_STATE);
    setActiveWalletMode("external_wallet");
    await clearWebSession;
  }, [dismissContractPicker]);

  const clearLocalPasskeySession = useCallback(async () => {
    webSignIn.current?.abort();
    const clearWebSession = clearPasskeyWebSession().catch(() => undefined);
    try {
      const { clearSmartAccountLocalSession } = await loadSmartAccountRuntime();
      await clearSmartAccountLocalSession();
      resetDiscoveredContracts(setDiscoveredContracts, setPendingPasskey, setIsContractPickerOpen);
      setState(DEFAULT_STATE);
      setActiveWalletMode("external_wallet");
    } catch (error) {
      setState((currentValue) => ({
        ...currentValue,
        isCreating: false,
        isReconnecting: false,
        isRestoring: false,
        error: getErrorMessage(error),
      }));
    } finally {
      await clearWebSession;
    }
  }, []);

  const clearPasskeyError = useCallback(() => {
    setState((currentValue) => ({ ...currentValue, error: null }));
  }, []);

  useEffect(() => {
    setIsSupported(isWebAuthnSupported());
    if (restoreAttemptedRef.current) {
      return;
    }

    restoreAttemptedRef.current = true;
    void restorePasskeySession();
  }, [restorePasskeySession]);

  const value = useMemo<TPasskeySmartAccountContextValue>(
    () => ({
      ...state,
      webSessionRevision,
      isSupported,
      hasConfig,
      activeWalletMode,
      discoveredContracts,
      isContractPickerOpen,
      createPasskeyAccount,
      reconnectPasskeyAccount,
      selectDiscoveredPasskeyContract,
      dismissContractPicker,
      restorePasskeySession,
      disconnectPasskeyAccount,
      clearLocalPasskeySession,
      clearPasskeyError,
      setActiveWalletMode,
    }),
    [
      activeWalletMode,
      clearPasskeyError,
      createPasskeyAccount,
      clearLocalPasskeySession,
      dismissContractPicker,
      discoveredContracts,
      disconnectPasskeyAccount,
      hasConfig,
      isContractPickerOpen,
      isSupported,
      reconnectPasskeyAccount,
      restorePasskeySession,
      selectDiscoveredPasskeyContract,
      state,
      webSessionRevision,
    ],
  );

  return (
    <PasskeySmartAccountContext.Provider value={value}>
      {children}
    </PasskeySmartAccountContext.Provider>
  );
}

export function usePasskeySmartAccount() {
  const context = useContext(PasskeySmartAccountContext);

  if (!context) {
    throw new Error("usePasskeySmartAccount must be used within PasskeySmartAccountProvider.");
  }

  return context;
}
