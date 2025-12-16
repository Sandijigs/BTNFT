;; BITF Staking Contract
;; Lock BITF tokens to earn rewards with time-based multipliers
;; Clarity 2.5+ | Epoch 2.5

;; ====================================
;; CONSTANTS & ERROR CODES
;; ====================================

(define-constant CONTRACT_OWNER tx-sender)
(define-constant TOKEN_CONTRACT .bitf-token)

;; Lock period durations in blocks (assuming ~10 min/block)
(define-constant LOCK_PERIOD_SHORT u1008) ;; ~7 days
(define-constant LOCK_PERIOD_MEDIUM u4320) ;; ~30 days
(define-constant LOCK_PERIOD_LONG u12960) ;; ~90 days

;; Reward multipliers (basis points: 10000 = 1x)
(define-constant MULTIPLIER_SHORT u11000) ;; 1.1x (10% APR)
(define-constant MULTIPLIER_MEDIUM u13000) ;; 1.3x (30% APR)
(define-constant MULTIPLIER_LONG u16000) ;; 1.6x (60% APR)

;; Error codes
(define-constant ERR_UNAUTHORIZED (err u2000))
(define-constant ERR_INVALID_AMOUNT (err u2001))
(define-constant ERR_INVALID_LOCK_PERIOD (err u2002))
(define-constant ERR_NO_STAKE_FOUND (err u2003))
(define-constant ERR_STAKE_LOCKED (err u2004))
(define-constant ERR_INSUFFICIENT_REWARDS (err u2005))
(define-constant ERR_ALREADY_STAKED (err u2006))

;; ====================================
;; DATA MAPS & VARS
;; ====================================

(define-map stakes
  { staker: principal }
  {
    amount: uint,
    lock-period: uint,
    start-block: uint,
    unlock-block: uint,
    multiplier: uint,
    claimed-rewards: uint
  }
)

(define-data-var total-staked uint u0)
(define-data-var reward-pool uint u0)
(define-data-var staking-enabled bool true)

;; ====================================
;; STAKING FUNCTIONS
;; ====================================

(define-public (stake (amount uint) (lock-period uint))
  (let
    (
      (staker tx-sender)
      (current-block block-height)
      (multiplier (get-multiplier lock-period))
      (unlock-block (+ current-block lock-period))
    )
    (asserts! (var-get staking-enabled) ERR_UNAUTHORIZED)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (> multiplier u0) ERR_INVALID_LOCK_PERIOD)
    (asserts! (is-none (map-get? stakes { staker: staker })) ERR_ALREADY_STAKED)

    ;; Transfer tokens from user to contract
    (try! (contract-call? TOKEN_CONTRACT transfer
      amount staker (as-contract tx-sender) none))

    ;; Record stake
    (map-set stakes
      { staker: staker }
      {
        amount: amount,
        lock-period: lock-period,
        start-block: current-block,
        unlock-block: unlock-block,
        multiplier: multiplier,
        claimed-rewards: u0
      }
    )

    (var-set total-staked (+ (var-get total-staked) amount))

    (print {
      event: "stake",
      staker: staker,
      amount: amount,
      lock-period: lock-period,
      unlock-block: unlock-block,
      multiplier: multiplier
    })
    (ok true)
  )
)

(define-public (unstake)
  (let
    (
      (staker tx-sender)
      (stake-data (unwrap! (map-get? stakes { staker: staker }) ERR_NO_STAKE_FOUND))
      (amount (get amount stake-data))
      (unlock-block (get unlock-block stake-data))
      (rewards (calculate-rewards staker))
    )
    (asserts! (>= block-height unlock-block) ERR_STAKE_LOCKED)
    (asserts! (>= (var-get reward-pool) rewards) ERR_INSUFFICIENT_REWARDS)

    ;; Return staked tokens
    (try! (as-contract (contract-call? TOKEN_CONTRACT transfer
      amount tx-sender staker none)))

    ;; Pay rewards if available
    (if (> rewards u0)
      (begin
        (try! (as-contract (contract-call? TOKEN_CONTRACT transfer
          rewards tx-sender staker none)))
        (var-set reward-pool (- (var-get reward-pool) rewards))
      )
      true
    )

    ;; Clean up stake
    (map-delete stakes { staker: staker })
    (var-set total-staked (- (var-get total-staked) amount))

    (print {
      event: "unstake",
      staker: staker,
      amount: amount,
      rewards: rewards,
      total-returned: (+ amount rewards)
    })
    (ok (+ amount rewards))
  )
)

(define-public (claim-rewards)
  (let
    (
      (staker tx-sender)
      (stake-data (unwrap! (map-get? stakes { staker: staker }) ERR_NO_STAKE_FOUND))
      (rewards (calculate-rewards staker))
      (claimed (get claimed-rewards stake-data))
    )
    (asserts! (> rewards u0) ERR_INVALID_AMOUNT)
    (asserts! (>= (var-get reward-pool) rewards) ERR_INSUFFICIENT_REWARDS)

    ;; Transfer rewards
    (try! (as-contract (contract-call? TOKEN_CONTRACT transfer
      rewards tx-sender staker none)))

    ;; Update claimed amount
    (map-set stakes
      { staker: staker }
      (merge stake-data { claimed-rewards: (+ claimed rewards) })
    )

    (var-set reward-pool (- (var-get reward-pool) rewards))

    (print {
      event: "claim-rewards",
      staker: staker,
      rewards: rewards
    })
    (ok rewards)
  )
)

;; ====================================
;; REWARD CALCULATION
;; ====================================

(define-read-only (calculate-rewards (staker principal))
  (match (map-get? stakes { staker: staker })
    stake-data
      (let
        (
          (amount (get amount stake-data))
          (multiplier (get multiplier stake-data))
          (start-block (get start-block stake-data))
          (unlock-block (get unlock-block stake-data))
          (claimed (get claimed-rewards stake-data))
          (blocks-staked (if (>= block-height unlock-block)
            (- unlock-block start-block)
            (- block-height start-block)))
          (lock-period (get lock-period stake-data))
          ;; Reward = (amount * multiplier * blocks-staked) / (lock-period * 10000)
          (raw-rewards (/ (* (* amount multiplier) blocks-staked)
                          (* lock-period u10000)))
        )
        (if (> raw-rewards claimed)
          (- raw-rewards claimed)
          u0
        )
      )
    u0
  )
)

(define-read-only (get-stake (staker principal))
  (map-get? stakes { staker: staker })
)

(define-read-only (get-multiplier (lock-period uint))
  (if (is-eq lock-period LOCK_PERIOD_SHORT)
    MULTIPLIER_SHORT
    (if (is-eq lock-period LOCK_PERIOD_MEDIUM)
      MULTIPLIER_MEDIUM
      (if (is-eq lock-period LOCK_PERIOD_LONG)
        MULTIPLIER_LONG
        u0
      )
    )
  )
)

;; ====================================
;; ADMIN FUNCTIONS
;; ====================================

(define-public (fund-reward-pool (amount uint))
  (begin
    (try! (contract-call? TOKEN_CONTRACT transfer
      amount tx-sender (as-contract tx-sender) none))
    (var-set reward-pool (+ (var-get reward-pool) amount))
    (print {
      event: "reward-pool-funded",
      amount: amount,
      new-pool-balance: (var-get reward-pool)
    })
    (ok true)
  )
)

(define-public (emergency-withdraw (recipient principal) (amount uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (try! (as-contract (contract-call? TOKEN_CONTRACT transfer
      amount tx-sender recipient none)))
    (print {
      event: "emergency-withdraw",
      recipient: recipient,
      amount: amount
    })
    (ok true)
  )
)

(define-public (toggle-staking)
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (var-set staking-enabled (not (var-get staking-enabled)))
    (ok (var-get staking-enabled))
  )
)

;; ====================================
;; READ-ONLY GETTERS
;; ====================================

(define-read-only (get-total-staked)
  (ok (var-get total-staked))
)

(define-read-only (get-reward-pool)
  (ok (var-get reward-pool))
)

(define-read-only (is-staking-enabled)
  (ok (var-get staking-enabled))
)

(define-read-only (get-lock-periods)
  (ok {
    short: LOCK_PERIOD_SHORT,
    medium: LOCK_PERIOD_MEDIUM,
    long: LOCK_PERIOD_LONG
  })
)

(define-read-only (get-multipliers)
  (ok {
    short: MULTIPLIER_SHORT,
    medium: MULTIPLIER_MEDIUM,
    long: MULTIPLIER_LONG
  })
)
