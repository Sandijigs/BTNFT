import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;

describe("BITF Token - Phase 1", () => {
  it("ensures simnet is well initialized", () => {
    expect(simnet.blockHeight).toBeDefined();
  });

  describe("Token Metadata", () => {
    it("returns correct token name", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-token",
        "get-name",
        [],
        deployer
      );
      expect(result).toBeOk(Cl.stringAscii("Bitcoin Internet Fungible"));
    });

    it("returns correct token symbol", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-token",
        "get-symbol",
        [],
        deployer
      );
      expect(result).toBeOk(Cl.stringAscii("BITF"));
    });

    it("returns correct decimals", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-token",
        "get-decimals",
        [],
        deployer
      );
      expect(result).toBeOk(Cl.uint(8));
    });

    it("returns max supply", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-token",
        "get-max-supply",
        [],
        deployer
      );
      expect(result).toBeOk(Cl.uint(100000000000000000));
    });
  });

  describe("Initial Mint", () => {
    it("mints initial supply to deployer", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-token",
        "get-balance",
        [Cl.principal(deployer)],
        deployer
      );
      expect(result).toBeOk(Cl.uint(100000000000000000));
    });

    it("sets correct total supply", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-token",
        "get-total-supply",
        [],
        deployer
      );
      expect(result).toBeOk(Cl.uint(100000000000000000));
    });
  });

  describe("Transfer", () => {
    it("allows token transfer", () => {
      const amount = 1000000000; // 10 BITF
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "transfer",
        [
          Cl.uint(amount),
          Cl.principal(deployer),
          Cl.principal(wallet1),
          Cl.none(),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      // Check balances
      const balanceWallet1 = simnet.callReadOnlyFn(
        "bitf-token",
        "get-balance",
        [Cl.principal(wallet1)],
        deployer
      );
      expect(balanceWallet1.result).toBeOk(Cl.uint(amount));
    });

    it("prevents transfer from unauthorized sender", () => {
      const amount = 1000000000;
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "transfer",
        [
          Cl.uint(amount),
          Cl.principal(deployer),
          Cl.principal(wallet2),
          Cl.none(),
        ],
        wallet1 // Wrong sender
      );
      expect(result).toBeErr(Cl.uint(1001)); // ERR_NOT_TOKEN_OWNER
    });

    it("prevents transfer to same address", () => {
      const amount = 1000000000;
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "transfer",
        [
          Cl.uint(amount),
          Cl.principal(deployer),
          Cl.principal(deployer),
          Cl.none(),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(1006)); // ERR_SAME_SENDER_RECIPIENT
    });

    it("supports transfer with memo", () => {
      const amount = 500000000;
      const memo = Cl.some(Cl.bufferFromUtf8("Payment for services"));
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "transfer",
        [Cl.uint(amount), Cl.principal(deployer), Cl.principal(wallet2), memo],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Burn", () => {
    it("allows token burn", () => {
      const burnAmount = 1000000000;
      const initialSupply = simnet.callReadOnlyFn(
        "bitf-token",
        "get-total-supply",
        [],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "bitf-token",
        "burn",
        [Cl.uint(burnAmount)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      // Check supply decreased
      const newSupply = simnet.callReadOnlyFn(
        "bitf-token",
        "get-total-supply",
        [],
        deployer
      );
      const initialValue = (initialSupply.result as any).value.value;
      const newValue = (newSupply.result as any).value.value;
      expect(newValue).toBe(initialValue - BigInt(burnAmount));
    });

    it("prevents burning zero amount", () => {
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "burn",
        [Cl.uint(0)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(1007)); // ERR_BURN_AMOUNT_ZERO
    });
  });

  describe("Mint Control", () => {
    it("allows owner to toggle mint", () => {
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "toggle-mint",
        [],
        deployer
      );
      expect(result).toBeOk(Cl.bool(false)); // Now disabled

      const mintStatus = simnet.callReadOnlyFn(
        "bitf-token",
        "is-mint-enabled",
        [],
        deployer
      );
      expect(mintStatus.result).toBeOk(Cl.bool(false));
    });

    it("prevents non-owner from toggling mint", () => {
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "toggle-mint",
        [],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(1000)); // ERR_UNAUTHORIZED
    });

    it("prevents minting when disabled", () => {
      // Disable minting
      simnet.callPublicFn("bitf-token", "toggle-mint", [], deployer);

      // Try to mint
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "mint",
        [Cl.uint(1000000), Cl.principal(wallet1)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(1003)); // ERR_MINT_DISABLED
    });
  });

  describe("Supply Cap", () => {
    it("enforces max supply cap", () => {
      // This would fail because initial mint already hit max supply
      const { result } = simnet.callPublicFn(
        "bitf-token",
        "mint",
        [Cl.uint(1), Cl.principal(wallet1)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(1004)); // ERR_MAX_SUPPLY_EXCEEDED
    });
  });
});
