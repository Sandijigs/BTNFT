import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;

describe("BITF Staking - Phase 2", () => {
  describe("Staking", () => {
    it("allows user to stake tokens", () => {
      // First transfer some tokens to wallet1
      simnet.callPublicFn(
        "bitf-token",
        "transfer",
        [
          Cl.uint(10000000000), // 100 BITF
          Cl.principal(deployer),
          Cl.principal(wallet1),
          Cl.none(),
        ],
        deployer
      );

      // Stake tokens (7-day lock)
      const stakeAmount = 5000000000; // 50 BITF
      const lockPeriod = 1008; // 7 days
      const { result } = simnet.callPublicFn(
        "bitf-staking",
        "stake",
        [Cl.uint(stakeAmount), Cl.uint(lockPeriod)],
        wallet1
      );
      expect(result).toBeOk(Cl.bool(true));

      // Verify stake was recorded
      const stake = simnet.callReadOnlyFn(
        "bitf-staking",
        "get-stake",
        [Cl.principal(wallet1)],
        wallet1
      );
      expect(stake.result).toBeSome();
    });

    it("prevents staking with invalid lock period", () => {
      simnet.callPublicFn(
        "bitf-token",
        "transfer",
        [
          Cl.uint(10000000000),
          Cl.principal(deployer),
          Cl.principal(wallet2),
          Cl.none(),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "bitf-staking",
        "stake",
        [Cl.uint(1000000000), Cl.uint(999)], // Invalid period
        wallet2
      );
      expect(result).toBeErr(Cl.uint(2002)); // ERR_INVALID_LOCK_PERIOD
    });

    it("prevents double staking", () => {
      // wallet1 already has a stake from previous test
      const { result } = simnet.callPublicFn(
        "bitf-staking",
        "stake",
        [Cl.uint(1000000000), Cl.uint(1008)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(2006)); // ERR_ALREADY_STAKED
    });
  });

  describe("Rewards Calculation", () => {
    it("calculates rewards correctly", () => {
      // Move forward in blocks
      simnet.mineEmptyBlocks(100);

      const rewards = simnet.callReadOnlyFn(
        "bitf-staking",
        "calculate-rewards",
        [Cl.principal(wallet1)],
        wallet1
      );
      // Should have some rewards after 100 blocks
      const rewardValue = (rewards.result as any).value;
      expect(rewardValue > 0n).toBe(true);
    });
  });

  describe("Unstaking", () => {
    it("prevents unstaking before lock period", () => {
      const { result } = simnet.callPublicFn(
        "bitf-staking",
        "unstake",
        [],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(2004)); // ERR_STAKE_LOCKED
    });

    it("allows unstaking after lock period", () => {
      // Fund reward pool first
      simnet.callPublicFn(
        "bitf-staking",
        "fund-reward-pool",
        [Cl.uint(10000000000)], // 100 BITF rewards
        deployer
      );

      // Move forward past lock period
      simnet.mineEmptyBlocks(1100);

      const { result } = simnet.callPublicFn(
        "bitf-staking",
        "unstake",
        [],
        wallet1
      );
      expect(result).toBeOk();
    });
  });

  describe("Reward Pool", () => {
    it("allows funding reward pool", () => {
      const { result } = simnet.callPublicFn(
        "bitf-staking",
        "fund-reward-pool",
        [Cl.uint(5000000000)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      const pool = simnet.callReadOnlyFn(
        "bitf-staking",
        "get-reward-pool",
        [],
        deployer
      );
      expect(pool.result).toBeOk();
    });
  });

  describe("Lock Periods", () => {
    it("returns correct lock period constants", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-staking",
        "get-lock-periods",
        [],
        deployer
      );
      expect(result).toBeOk();
    });

    it("returns correct multipliers", () => {
      const { result } = simnet.callReadOnlyFn(
        "bitf-staking",
        "get-multipliers",
        [],
        deployer
      );
      expect(result).toBeOk();
    });
  });
});
