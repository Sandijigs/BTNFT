import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

describe("BITF Tipper - Phase 4", () => {
  beforeEach(() => {
    // Fund wallet1 with tokens for tipping
    simnet.callPublicFn(
      "bitf-token",
      "transfer",
      [
        Cl.uint(50000000000), // 500 BITF
        Cl.principal(deployer),
        Cl.principal(wallet1),
        Cl.none(),
      ],
      deployer
    );
  });

  describe("Tipping", () => {
    it("allows sending tips", () => {
      const tipAmount = 1000000000; // 10 BITF
      const message = Cl.some(Cl.stringUtf8("Great work!"));

      const { result } = simnet.callPublicFn(
        "bitf-tipper",
        "send-tip",
        [Cl.principal(wallet2), Cl.uint(tipAmount), message],
        wallet1
      );
      expect(result).toBeOk();

      // Check tip was recorded
      const tipId = (result.value as any).value;
      const tip = simnet.callReadOnlyFn(
        "bitf-tipper",
        "get-tip",
        [Cl.uint(Number(tipId))],
        wallet1
      );
      expect(tip.result).toBeSome();
    });

    it("prevents tipping to self", () => {
      const { result } = simnet.callPublicFn(
        "bitf-tipper",
        "send-tip",
        [Cl.principal(wallet1), Cl.uint(1000000000), Cl.none()],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(4002)); // ERR_INVALID_RECIPIENT
    });

    it("prevents tipping zero amount", () => {
      const { result } = simnet.callPublicFn(
        "bitf-tipper",
        "send-tip",
        [Cl.principal(wallet2), Cl.uint(0), Cl.none()],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(4001)); // ERR_INVALID_AMOUNT
    });

    it("updates tipping stats", () => {
      simnet.callPublicFn(
        "bitf-tipper",
        "send-tip",
        [Cl.principal(wallet2), Cl.uint(1000000000), Cl.none()],
        wallet1
      );

      const { result } = simnet.callReadOnlyFn(
        "bitf-tipper",
        "get-tipping-stats",
        [],
        wallet1
      );
      expect(result).toBeOk();
    });
  });

  describe("HTLC Atomic Swaps", () => {
    it("allows creating HTLC", () => {
      const htlcId = new Uint8Array(32).fill(1);
      const secret = new Uint8Array(32).fill(2);
      const hashLock = new Uint8Array(32); // In real scenario, this would be sha256(secret)
      const amount = 5000000000; // 50 BITF

      const { result } = simnet.callPublicFn(
        "bitf-tipper",
        "create-htlc",
        [
          Cl.buffer(htlcId),
          Cl.principal(wallet2),
          Cl.uint(amount),
          Cl.buffer(hashLock),
        ],
        wallet1
      );
      expect(result).toBeOk(Cl.bool(true));

      // Check HTLC was created
      const htlc = simnet.callReadOnlyFn(
        "bitf-tipper",
        "get-htlc",
        [Cl.buffer(htlcId)],
        wallet1
      );
      expect(htlc.result).toBeSome();
    });

    it("prevents creating duplicate HTLC", () => {
      const htlcId = new Uint8Array(32).fill(1);
      const hashLock = new Uint8Array(32);

      // Try to create same HTLC again
      const { result } = simnet.callPublicFn(
        "bitf-tipper",
        "create-htlc",
        [
          Cl.buffer(htlcId),
          Cl.principal(wallet3),
          Cl.uint(1000000000),
          Cl.buffer(hashLock),
        ],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(4007)); // ERR_HTLC_ALREADY_EXISTS
    });

    it("prevents claiming HTLC before timelock with wrong secret", () => {
      const htlcId = new Uint8Array(32).fill(1);
      const wrongSecret = new Uint8Array(32).fill(99);

      const { result } = simnet.callPublicFn(
        "bitf-tipper",
        "claim-htlc",
        [Cl.buffer(htlcId), Cl.buffer(wrongSecret)],
        wallet2
      );
      expect(result).toBeErr(Cl.uint(4006)); // ERR_INVALID_SECRET
    });

    it("allows refund after timelock", () => {
      const htlcId = new Uint8Array(32).fill(3);
      const hashLock = new Uint8Array(32);

      // Create new HTLC
      simnet.callPublicFn(
        "bitf-tipper",
        "create-htlc",
        [
          Cl.buffer(htlcId),
          Cl.principal(wallet2),
          Cl.uint(1000000000),
          Cl.buffer(hashLock),
        ],
        wallet1
      );

      // Move past timelock
      simnet.mineEmptyBlocks(200);

      const { result } = simnet.callPublicFn(
        "bitf-tipper",
        "refund-htlc",
        [Cl.buffer(htlcId)],
        wallet1
      );
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Statistics", () => {
    it("tracks tip counter", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-tipper",
        "get-tip-counter",
        [],
        wallet1
      );
      expect(result).toBeOk();
    });
  });
});
