import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sanitizeSupportedEscrowAsset } from "../../convex/_shared/escrowAssets";

const networkPassphrase = Networks.TESTNET;
const stablecoinIssuer = Keypair.random().publicKey();
const stablecoinContractId = new Asset("USDC", stablecoinIssuer).contractId(networkPassphrase);
const nativeXlmContractId = Asset.native().contractId(networkPassphrase);
const unrelatedContractId = new Asset("OTHER", Keypair.random().publicKey()).contractId(
  networkPassphrase,
);

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE", networkPassphrase);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", stablecoinContractId);
  vi.stubEnv("NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID", nativeXlmContractId);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("configured backend escrow asset compatibility", () => {
  it("accepts the configured stablecoin and native XLM contract IDs", () => {
    expect(sanitizeSupportedEscrowAsset(stablecoinContractId)).toBe(stablecoinContractId);
    expect(sanitizeSupportedEscrowAsset(nativeXlmContractId)).toBe(nativeXlmContractId);
  });

  it("resolves a configured classic issuer to the same network-specific SAC contract ID", () => {
    vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", stablecoinIssuer);

    expect(sanitizeSupportedEscrowAsset(stablecoinContractId)).toBe(stablecoinContractId);
  });

  it("rejects unsupported contract IDs and classic issuer addresses", () => {
    expect(() => sanitizeSupportedEscrowAsset(unrelatedContractId)).toThrow(
      "This job uses an unsupported escrow asset.",
    );
    expect(() => sanitizeSupportedEscrowAsset(stablecoinIssuer)).toThrow(
      "Escrow asset must be a Stellar contract ID.",
    );
  });

  it("preserves the existing permissive fallback when no asset is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID", "");

    expect(sanitizeSupportedEscrowAsset(unrelatedContractId)).toBe(unrelatedContractId);
  });
});
