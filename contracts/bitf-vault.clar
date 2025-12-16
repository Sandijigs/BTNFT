;; BITF Vault Contract
;; Deposit sBTC/STX as collateral to mint yield-bearing bitfUSD
;; Over-collateralized vault system (future stablecoin path)
;; Clarity 2.5+ | Epoch 2.5

;; ====================================
;; CONSTANTS & ERROR CODES
;; ====================================

(define-constant CONTRACT_OWNER tx-sender)
(define-constant TOKEN_CONTRACT .bitf-token)

;; Collateralization ratios (basis points: 10000 = 100%)
(define-constant MIN_COLLATERAL_RATIO u15000) ;; 150%
(define-constant LIQUIDATION_RATIO u12000) ;; 120%
(define-constant LIQUIDATION_PENALTY u11000) ;; 10% penalty

;; Price precision
(define-constant PRICE_PRECISION u100000000) ;; 8 decimals

;; Error codes
(define-constant ERR_UNAUTHORIZED (err u3000))
(define-constant ERR_INVALID_AMOUNT (err u3001))
(define-constant ERR_INSUFFICIENT_COLLATERAL (err u3002))
(define-constant ERR_NO_VAULT_FOUND (err u3003))
(define-constant ERR_VAULT_UNDERCOLLATERALIZED (err u3004))
(define-constant ERR_VAULT_HEALTHY (err u3005))
(define-constant ERR_INVALID_PRICE (err u3006))

;; ====================================
;; DATA MAPS & VARS
;; ====================================

(define-fungible-token bitfusd u1000000000000000000) ;; 10B max supply

(define-map vaults
  { owner: principal }
  {
    collateral-stx: uint,
    collateral-sbtc: uint,
    debt-bitfusd: uint,
    created-at: uint
  }
)

;; Oracle prices (owner-controlled for MVP, decentralize later)
(define-data-var stx-price uint u50000000) ;; $0.50 per STX (8 decimals)
(define-data-var sbtc-price uint u10000000000000) ;; $100,000 per sBTC (8 decimals)
(define-data-var bitfusd-price uint u100000000) ;; $1.00 per bitfUSD (8 decimals)

(define-data-var total-collateral-stx uint u0)
(define-data-var total-collateral-sbtc uint u0)
(define-data-var total-debt uint u0)
(define-data-var vaults-enabled bool true)

;; ====================================
;; VAULT MANAGEMENT
;; ====================================

(define-public (open-vault-stx (collateral-amount uint) (mint-amount uint))
  (let
    (
      (vault-owner tx-sender)
      (existing-vault (map-get? vaults { owner: vault-owner }))
      (collateral-value (calculate-stx-value collateral-amount))
      (debt-value (calculate-bitfusd-value mint-amount))
      (collateral-ratio (/ (* collateral-value u10000) debt-value))
    )
    (asserts! (var-get vaults-enabled) ERR_UNAUTHORIZED)
    (asserts! (> collateral-amount u0) ERR_INVALID_AMOUNT)
    (asserts! (> mint-amount u0) ERR_INVALID_AMOUNT)
    (asserts! (>= collateral-ratio MIN_COLLATERAL_RATIO) ERR_INSUFFICIENT_COLLATERAL)

    ;; Transfer STX collateral to contract
    (try! (stx-transfer? collateral-amount vault-owner (as-contract tx-sender)))

    ;; Create or update vault
    (match existing-vault
      vault
        (map-set vaults
          { owner: vault-owner }
          {
            collateral-stx: (+ (get collateral-stx vault) collateral-amount),
            collateral-sbtc: (get collateral-sbtc vault),
            debt-bitfusd: (+ (get debt-bitfusd vault) mint-amount),
            created-at: (get created-at vault)
          }
        )
      (map-set vaults
        { owner: vault-owner }
        {
          collateral-stx: collateral-amount,
          collateral-sbtc: u0,
          debt-bitfusd: mint-amount,
          created-at: block-height
        }
      )
    )

    ;; Mint bitfUSD to user
    (try! (ft-mint? bitfusd mint-amount vault-owner))

    (var-set total-collateral-stx (+ (var-get total-collateral-stx) collateral-amount))
    (var-set total-debt (+ (var-get total-debt) mint-amount))

    (print {
      event: "vault-opened",
      owner: vault-owner,
      collateral-stx: collateral-amount,
      minted: mint-amount,
      collateral-ratio: collateral-ratio
    })
    (ok true)
  )
)

(define-public (add-collateral-stx (amount uint))
  (let
    (
      (vault-owner tx-sender)
      (vault (unwrap! (map-get? vaults { owner: vault-owner }) ERR_NO_VAULT_FOUND))
    )
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)

    ;; Transfer STX to contract
    (try! (stx-transfer? amount vault-owner (as-contract tx-sender)))

    ;; Update vault
    (map-set vaults
      { owner: vault-owner }
      (merge vault { collateral-stx: (+ (get collateral-stx vault) amount) })
    )

    (var-set total-collateral-stx (+ (var-get total-collateral-stx) amount))

    (print {
      event: "collateral-added",
      owner: vault-owner,
      amount: amount,
      new-ratio: (get-vault-ratio vault-owner)
    })
    (ok true)
  )
)

(define-public (repay-debt (amount uint))
  (let
    (
      (vault-owner tx-sender)
      (vault (unwrap! (map-get? vaults { owner: vault-owner }) ERR_NO_VAULT_FOUND))
      (current-debt (get debt-bitfusd vault))
      (repay-amount (if (> amount current-debt) current-debt amount))
    )
    (asserts! (> repay-amount u0) ERR_INVALID_AMOUNT)

    ;; Burn bitfUSD from user
    (try! (ft-burn? bitfusd repay-amount vault-owner))

    ;; Update vault
    (map-set vaults
      { owner: vault-owner }
      (merge vault { debt-bitfusd: (- current-debt repay-amount) })
    )

    (var-set total-debt (- (var-get total-debt) repay-amount))

    (print {
      event: "debt-repaid",
      owner: vault-owner,
      amount: repay-amount,
      remaining-debt: (- current-debt repay-amount)
    })
    (ok repay-amount)
  )
)

(define-public (withdraw-collateral-stx (amount uint))
  (let
    (
      (vault-owner tx-sender)
      (vault (unwrap! (map-get? vaults { owner: vault-owner }) ERR_NO_VAULT_FOUND))
      (new-collateral (- (get collateral-stx vault) amount))
      (debt (get debt-bitfusd vault))
      (new-collateral-value (calculate-stx-value new-collateral))
      (debt-value (calculate-bitfusd-value debt))
      (new-ratio (if (is-eq debt u0)
        u999999
        (/ (* new-collateral-value u10000) debt-value)))
    )
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (>= new-collateral u0) ERR_INSUFFICIENT_COLLATERAL)
    (asserts!
      (or (is-eq debt u0) (>= new-ratio MIN_COLLATERAL_RATIO))
      ERR_VAULT_UNDERCOLLATERALIZED
    )

    ;; Return STX to user
    (try! (as-contract (stx-transfer? amount tx-sender vault-owner)))

    ;; Update vault
    (map-set vaults
      { owner: vault-owner }
      (merge vault { collateral-stx: new-collateral })
    )

    (var-set total-collateral-stx (- (var-get total-collateral-stx) amount))

    (print {
      event: "collateral-withdrawn",
      owner: vault-owner,
      amount: amount,
      new-ratio: new-ratio
    })
    (ok true)
  )
)

;; ====================================
;; LIQUIDATION
;; ====================================

(define-public (liquidate-vault (vault-owner principal))
  (let
    (
      (vault (unwrap! (map-get? vaults { owner: vault-owner }) ERR_NO_VAULT_FOUND))
      (collateral-ratio (unwrap! (get-vault-ratio vault-owner) ERR_NO_VAULT_FOUND))
      (debt (get debt-bitfusd vault))
      (collateral-stx (get collateral-stx vault))
      (liquidator tx-sender)
    )
    (asserts! (< collateral-ratio LIQUIDATION_RATIO) ERR_VAULT_HEALTHY)

    ;; Liquidator burns debt + penalty
    (let
      (
        (liquidation-cost (/ (* debt LIQUIDATION_PENALTY) u10000))
      )
      (try! (ft-burn? bitfusd liquidation-cost liquidator))

      ;; Transfer collateral to liquidator
      (try! (as-contract (stx-transfer? collateral-stx tx-sender liquidator)))

      ;; Close vault
      (map-delete vaults { owner: vault-owner })
      (var-set total-debt (- (var-get total-debt) debt))
      (var-set total-collateral-stx (- (var-get total-collateral-stx) collateral-stx))

      (print {
        event: "vault-liquidated",
        vault-owner: vault-owner,
        liquidator: liquidator,
        collateral-seized: collateral-stx,
        debt-cleared: debt
      })
      (ok true)
    )
  )
)

;; ====================================
;; CALCULATION HELPERS
;; ====================================

(define-read-only (calculate-stx-value (amount uint))
  (/ (* amount (var-get stx-price)) PRICE_PRECISION)
)

(define-read-only (calculate-bitfusd-value (amount uint))
  (/ (* amount (var-get bitfusd-price)) PRICE_PRECISION)
)

(define-read-only (get-vault-ratio (owner principal))
  (match (map-get? vaults { owner: owner })
    vault
      (let
        (
          (collateral-value (calculate-stx-value (get collateral-stx vault)))
          (debt-value (calculate-bitfusd-value (get debt-bitfusd vault)))
        )
        (if (is-eq debt-value u0)
          (ok u999999)
          (ok (/ (* collateral-value u10000) debt-value))
        )
      )
    ERR_NO_VAULT_FOUND
  )
)

(define-read-only (get-vault (owner principal))
  (map-get? vaults { owner: owner })
)

;; ====================================
;; ORACLE FUNCTIONS (ADMIN)
;; ====================================

(define-public (update-stx-price (new-price uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (asserts! (> new-price u0) ERR_INVALID_PRICE)
    (var-set stx-price new-price)
    (print { event: "stx-price-updated", price: new-price })
    (ok true)
  )
)

(define-public (update-sbtc-price (new-price uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (asserts! (> new-price u0) ERR_INVALID_PRICE)
    (var-set sbtc-price new-price)
    (print { event: "sbtc-price-updated", price: new-price })
    (ok true)
  )
)

(define-public (toggle-vaults)
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (var-set vaults-enabled (not (var-get vaults-enabled)))
    (ok (var-get vaults-enabled))
  )
)

;; ====================================
;; READ-ONLY GETTERS
;; ====================================

(define-read-only (get-prices)
  (ok {
    stx: (var-get stx-price),
    sbtc: (var-get sbtc-price),
    bitfusd: (var-get bitfusd-price)
  })
)

(define-read-only (get-protocol-stats)
  (ok {
    total-collateral-stx: (var-get total-collateral-stx),
    total-collateral-sbtc: (var-get total-collateral-sbtc),
    total-debt: (var-get total-debt),
    vaults-enabled: (var-get vaults-enabled)
  })
)

(define-read-only (get-bitfusd-balance (account principal))
  (ok (ft-get-balance bitfusd account))
)
