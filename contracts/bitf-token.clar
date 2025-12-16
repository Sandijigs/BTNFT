;; BITF Token - Bitcoin Internet Fungible
;; SIP-010 Fungible Token Standard
;; Clarity 2.5+ | Epoch 2.5
;; Production-ready, audit-focused implementation

;; ====================================
;; CONSTANTS & ERROR CODES
;; ====================================

(define-constant CONTRACT_OWNER tx-sender)
(define-constant TOKEN_NAME "Bitcoin Internet Fungible")
(define-constant TOKEN_SYMBOL "BITF")
(define-constant TOKEN_DECIMALS u8)
(define-constant MAX_SUPPLY u100000000000000000) ;; 100M tokens with 8 decimals

;; Error codes
(define-constant ERR_UNAUTHORIZED (err u1000))
(define-constant ERR_NOT_TOKEN_OWNER (err u1001))
(define-constant ERR_INSUFFICIENT_BALANCE (err u1002))
(define-constant ERR_MINT_DISABLED (err u1003))
(define-constant ERR_MAX_SUPPLY_EXCEEDED (err u1004))
(define-constant ERR_INVALID_AMOUNT (err u1005))
(define-constant ERR_SAME_SENDER_RECIPIENT (err u1006))
(define-constant ERR_BURN_AMOUNT_ZERO (err u1007))

;; ====================================
;; DATA VARS & MAPS
;; ====================================

(define-fungible-token bitf MAX_SUPPLY)

(define-data-var mint-enabled bool true)
(define-data-var token-uri (optional (string-utf8 256))
  (some u"https://bitf.finance/metadata.json"))

;; ====================================
;; SIP-010 TRAIT IMPLEMENTATION
;; ====================================

(define-public (transfer
    (amount uint)
    (sender principal)
    (recipient principal)
    (memo (optional (buff 34))))
  (begin
    (asserts! (is-eq tx-sender sender) ERR_NOT_TOKEN_OWNER)
    (asserts! (not (is-eq sender recipient)) ERR_SAME_SENDER_RECIPIENT)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)

    (try! (ft-transfer? bitf amount sender recipient))

    (match memo to-print
      (print {
        event: "transfer",
        from: sender,
        to: recipient,
        amount: amount,
        memo: to-print
      })
      (print {
        event: "transfer",
        from: sender,
        to: recipient,
        amount: amount
      })
    )
    (ok true)
  )
)

(define-read-only (get-name)
  (ok TOKEN_NAME)
)

(define-read-only (get-symbol)
  (ok TOKEN_SYMBOL)
)

(define-read-only (get-decimals)
  (ok TOKEN_DECIMALS)
)

(define-read-only (get-balance (account principal))
  (ok (ft-get-balance bitf account))
)

(define-read-only (get-total-supply)
  (ok (ft-get-supply bitf))
)

(define-read-only (get-token-uri)
  (ok (var-get token-uri))
)

;; ====================================
;; MINT & BURN FUNCTIONS
;; ====================================

(define-public (mint (amount uint) (recipient principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (asserts! (var-get mint-enabled) ERR_MINT_DISABLED)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts!
      (<= (+ (ft-get-supply bitf) amount) MAX_SUPPLY)
      ERR_MAX_SUPPLY_EXCEEDED
    )

    (try! (ft-mint? bitf amount recipient))

    (print {
      event: "mint",
      to: recipient,
      amount: amount,
      total-supply: (ft-get-supply bitf)
    })
    (ok true)
  )
)

(define-public (burn (amount uint))
  (begin
    (asserts! (> amount u0) ERR_BURN_AMOUNT_ZERO)
    (asserts!
      (>= (ft-get-balance bitf tx-sender) amount)
      ERR_INSUFFICIENT_BALANCE
    )

    (try! (ft-burn? bitf amount tx-sender))

    (print {
      event: "burn",
      from: tx-sender,
      amount: amount,
      total-supply: (ft-get-supply bitf)
    })
    (ok true)
  )
)

;; ====================================
;; ADMIN FUNCTIONS
;; ====================================

(define-public (toggle-mint)
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (var-set mint-enabled (not (var-get mint-enabled)))
    (print {
      event: "mint-toggled",
      enabled: (var-get mint-enabled)
    })
    (ok (var-get mint-enabled))
  )
)

(define-public (set-token-uri (new-uri (optional (string-utf8 256))))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (var-set token-uri new-uri)
    (print {
      event: "token-uri-updated",
      uri: new-uri
    })
    (ok true)
  )
)

;; ====================================
;; READ-ONLY HELPERS
;; ====================================

(define-read-only (is-mint-enabled)
  (ok (var-get mint-enabled))
)

(define-read-only (get-max-supply)
  (ok MAX_SUPPLY)
)

(define-read-only (get-circulating-supply)
  (ok (ft-get-supply bitf))
)

(define-read-only (get-remaining-supply)
  (ok (- MAX_SUPPLY (ft-get-supply bitf)))
)

;; ====================================
;; INITIALIZATION
;; ====================================
;; Mint initial supply to deployer
;; Comment out for fair launch (no premine)
(begin
  (try! (ft-mint? bitf u100000000000000000 CONTRACT_OWNER))
  (print {
    event: "token-deployed",
    name: TOKEN_NAME,
    symbol: TOKEN_SYMBOL,
    decimals: TOKEN_DECIMALS,
    max-supply: MAX_SUPPLY,
    initial-mint: u100000000000000000,
    deployer: CONTRACT_OWNER
  })
)
