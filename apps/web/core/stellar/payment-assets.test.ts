import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const runtime = vi.hoisted(() => ({
  env: {
    NEXT_PUBLIC_STELLAR_NETWORK: "testnet",
    NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
    NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID: undefined as string | undefined,
    NEXT_PUBLIC_STABLECOIN_DECIMALS: 7,
    NEXT_PUBLIC_STABLECOIN_SYMBOL: "USDC",
    NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID: undefined as string | undefined,
  },
}));

vi.mock("@/core/config/env", () => ({ env: runtime.env }));

async function loadPaymentAssets(config: {
  stablecoinId?: string;
  decimals?: number;
  nativeXlmId?: string;
}) {
  runtime.env.NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID = config.stablecoinId;
  runtime.env.NEXT_PUBLIC_STABLECOIN_DECIMALS = config.decimals ?? 7;
  runtime.env.NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID = config.nativeXlmId;
  vi.resetModules();
  return await import("./payment-assets");
}

const stablecoinIssuer = Keypair.random().publicKey();
const stablecoinContractId = new Asset("USDC", stablecoinIssuer).contractId(Networks.TESTNET);
const nativeXlmContractId = Asset.native().contractId(Networks.TESTNET);
const unrelatedContractId = new Asset("OTHER", Keypair.random().publicKey()).contractId(
  Networks.TESTNET,
);

beforeEach(() => {
  runtime.env.NEXT_PUBLIC_STELLAR_NETWORK = "testnet";
  runtime.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE = Networks.TESTNET;
  runtime.env.NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID = undefined;
  runtime.env.NEXT_PUBLIC_STABLECOIN_DECIMALS = 7;
  runtime.env.NEXT_PUBLIC_STABLECOIN_SYMBOL = "USDC";
  runtime.env.NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID = undefined;
});

afterEach(() => {
  vi.resetModules();
});

describe("configured escrow asset compatibility", () => {
  it("accepts the configured stablecoin and optional native XLM contract IDs", async () => {
    const paymentAssets = await loadPaymentAssets({
      stablecoinId: stablecoinContractId,
      nativeXlmId: nativeXlmContractId,
    });

    expect(paymentAssets.requireSupportedEscrowAsset(stablecoinContractId)).toMatchObject({
      kind: "stablecoin",
      tokenContractId: stablecoinContractId,
      decimals: 7,
    });
    expect(paymentAssets.requireSupportedEscrowAsset(nativeXlmContractId)).toMatchObject({
      kind: "native_xlm",
      tokenContractId: nativeXlmContractId,
      decimals: 7,
    });
  });

  it("converts a configured classic issuer to its network-specific SAC contract ID", async () => {
    const paymentAssets = await loadPaymentAssets({ stablecoinId: stablecoinIssuer });

    expect(paymentAssets.getPrimaryEscrowAsset().tokenContractId).toBe(stablecoinContractId);
    expect(paymentAssets.requireSupportedEscrowAsset(stablecoinContractId).isConfigured).toBe(true);
  });

  it("rejects unrelated, malformed, and unconfigured native asset IDs", async () => {
    const paymentAssets = await loadPaymentAssets({ stablecoinId: stablecoinContractId });

    expect(paymentAssets.isSupportedEscrowAsset(stablecoinContractId)).toBe(true);
    expect(paymentAssets.isSupportedEscrowAsset(unrelatedContractId)).toBe(false);
    expect(() => paymentAssets.requireSupportedEscrowAsset(unrelatedContractId)).toThrow(
      "This job uses an unsupported escrow asset.",
    );
    expect(() => paymentAssets.requireSupportedEscrowAsset(stablecoinIssuer)).toThrow(
      "This job uses an unsupported escrow asset.",
    );
    expect(() => paymentAssets.requireSupportedEscrowAsset(nativeXlmContractId)).toThrow(
      "This job uses an unsupported escrow asset.",
    );
  });
});

describe("escrow asset amount conversion", () => {
  it.each([
    { decimals: 0, amount: "42", tokenUnits: 42n, formatted: "42" },
    { decimals: 6, amount: "42.123456", tokenUnits: 42_123_456n, formatted: "42.123456" },
    { decimals: 7, amount: "42.1234567", tokenUnits: 421_234_567n, formatted: "42.1234567" },
    {
      decimals: 18,
      amount: "0.000000000000000001",
      tokenUnits: 1n,
      formatted: "0.000000000000000001",
    },
    {
      decimals: 7,
      amount: "9007199254740993.0000001",
      tokenUnits: 90_071_992_547_409_930_000_001n,
      formatted: "9007199254740993.0000001",
    },
  ])(
    "round-trips $amount with $decimals decimals",
    async ({ decimals, amount, tokenUnits, formatted }) => {
      const paymentAssets = await loadPaymentAssets({
        stablecoinId: stablecoinContractId,
        decimals,
      });
      const asset = paymentAssets.requireSupportedEscrowAsset(stablecoinContractId);

      expect(paymentAssets.parseEscrowAssetAmount(asset, amount)).toBe(tokenUnits);
      expect(paymentAssets.formatEscrowAssetAmount(asset, tokenUnits)).toBe(formatted);
    },
  );

  it.each(["0", "-1", "1.00000000", "1.00000001", "invalid"])(
    "rejects %s at seven-decimal precision",
    async (amount) => {
      const paymentAssets = await loadPaymentAssets({ stablecoinId: stablecoinContractId });
      const asset = paymentAssets.requireSupportedEscrowAsset(stablecoinContractId);

      expect(() => paymentAssets.parseEscrowAssetAmount(asset, amount)).toThrow();
    },
  );

  it("applies the same conversion rules to native XLM", async () => {
    const paymentAssets = await loadPaymentAssets({ nativeXlmId: nativeXlmContractId });
    const asset = paymentAssets.requireSupportedEscrowAsset(nativeXlmContractId);

    expect(paymentAssets.parseEscrowAssetAmount(asset, "0.0000001")).toBe(1n);
    expect(paymentAssets.formatEscrowAssetAmount(asset, 1n)).toBe("0.0000001");
    expect(() => paymentAssets.parseEscrowAssetAmount(asset, "0.00000001")).toThrow();
  });
});
