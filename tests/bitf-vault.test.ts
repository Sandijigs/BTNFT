import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;

describe("BITF Vault - Phase 3", () => {
  describe("Vault Creation", () => {
    it("allows opening vault with sufficient collateral", () => {
      const collateral = 1000000000; // 10 STX
      const mintAmount = 300000000; // 3 bitfUSD (well over-collateralized at $0.50/STX)

      const { result } = simnet.callPublicFn(
        "bitf-vault",
        "open-vault-stx",
        [Cl.uint(collateral), Cl.uint(mintAmount)],
        wallet1
      );
      expect(result).toBeOk(Cl.bool(true));

      // Check vault was created
      const vault = simnet.callReadOnlyFn(
        "bitf-vault",
        "get-vault",
        [Cl.principal(wallet1)],
        wallet1
      );
      expect(vault.result).toBeSome();
    });

    it("prevents vault with insufficient collateral", () => {
      const collateral = 100000000; // 1 STX
      const mintAmount = 10000000000; // 100 bitfUSD (under-collateralized)

      const { result } = simnet.callPublicFn(
        "bitf-vault",
        "open-vault-stx",
        [Cl.uint(collateral), Cl.uint(mintAmount)],
        wallet2
      );
      expect(result).toBeErr(Cl.uint(3002)); // ERR_INSUFFICIENT_COLLATERAL
    });
  });

  describe("Collateral Management", () => {
    it("allows adding collateral", () => {
      const addAmount = 500000000; // 5 STX

      const { result } = simnet.callPublicFn(
        "bitf-vault",
        "add-collateral-stx",
        [Cl.uint(addAmount)],
        wallet1
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("allows withdrawing collateral if ratio maintained", () => {
      const withdrawAmount = 100000000; // 1 STX

      const { result } = simnet.callPublicFn(
        "bitf-vault",
        "withdraw-collateral-stx",
        [Cl.uint(withdrawAmount)],
        wallet1
      );
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Debt Management", () => {
    it("allows repaying debt", () => {
      const repayAmount = 100000000; // 1 bitfUSD

      const { result } = simnet.callPublicFn(
        "bitf-vault",
        "repay-debt",
        [Cl.uint(repayAmount)],
        wallet1
      );
      expect(result).toBeOk();
    });
  });

  describe("Price Oracle", () => {
    it("allows owner to update prices", () => {
      const newPrice = 60000000; // $0.60 per STX

      const { result } = simnet.callPublicFn(
        "bitf-vault",
        "update-stx-price",
        [Cl.uint(newPrice)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("prevents non-owner from updating prices", () => {
      const { result } = simnet.callPublicFn(
        "bitf-vault",
        "update-stx-price",
        [Cl.uint(70000000)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(3000)); // ERR_UNAUTHORIZED
    });

    it("returns current prices", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-vault",
        "get-prices",
        [],
        deployer
      );
      expect(result).toBeOk();
    });
  });

  describe("Vault Ratio", () => {
    it("calculates vault ratio correctly", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-vault",
        "get-vault-ratio",
        [Cl.principal(wallet1)],
        wallet1
      );
      expect(result).toBeOk();
    });
  });

  describe("Protocol Stats", () => {
    it("returns protocol statistics", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-vault",
        "get-protocol-stats",
        [],
        deployer
      );
      expect(result).toBeOk();
    });
  });
});
