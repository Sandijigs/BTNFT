;; BITF Tipper Contract
;; Bitcoin-native tipping protocol with HTLC atomic swaps
;; Clarity 2.5+ | Epoch 2.5

;; ====================================
;; CONSTANTS & ERROR CODES
;; ====================================

(define-constant CONTRACT_OWNER tx-sender)
(define-constant TOKEN_CONTRACT .bitf-token)

;; HTLC timelock (blocks)
(define-constant HTLC_TIMELOCK u144) ;; ~24 hours

;; Error codes
(define-constant ERR_UNAUTHORIZED (err u4000))
(define-constant ERR_INVALID_AMOUNT (err u4001))
(define-constant ERR_INVALID_RECIPIENT (err u4002))
(define-constant ERR_HTLC_NOT_FOUND (err u4003))
(define-constant ERR_HTLC_EXPIRED (err u4004))
(define-constant ERR_HTLC_NOT_EXPIRED (err u4005))
(define-constant ERR_INVALID_SECRET (err u4006))
(define-constant ERR_HTLC_ALREADY_EXISTS (err u4007))

;; ====================================
;; DATA MAPS & VARS
;; ====================================

(define-map tips
  { tip-id: uint }
  {
    tipper: principal,
    recipient: principal,
    amount: uint,
    message: (optional (string-utf8 256)),
    block-height: uint
  }
)

(define-map htlcs
  { htlc-id: (buff 32) }
  {
    sender: principal,
    recipient: principal,
    amount: uint,
    hash-lock: (buff 32),
    time-lock: uint,
    claimed: bool,
    refunded: bool
  }
)

(define-data-var tip-counter uint u0)
(define-data-var total-tips uint u0)
(define-data-var total-tips-volume uint u0)

;; ====================================
;; TIPPING FUNCTIONS
;; ====================================

(define-public (send-tip
    (recipient principal)
    (amount uint)
    (message (optional (string-utf8 256))))
  (let
    (
      (tip-id (+ (var-get tip-counter) u1))
      (tipper tx-sender)
    )
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (not (is-eq tipper recipient)) ERR_INVALID_RECIPIENT)

    ;; Transfer tokens from tipper to recipient
    (try! (contract-call? TOKEN_CONTRACT transfer
      amount tipper recipient message))

    ;; Record tip
    (map-set tips
      { tip-id: tip-id }
      {
        tipper: tipper,
        recipient: recipient,
        amount: amount,
        message: message,
        block-height: block-height
      }
    )

    (var-set tip-counter tip-id)
    (var-set total-tips (+ (var-get total-tips) u1))
    (var-set total-tips-volume (+ (var-get total-tips-volume) amount))

    (print {
      event: "tip-sent",
      tip-id: tip-id,
      tipper: tipper,
      recipient: recipient,
      amount: amount,
      message: message
    })
    (ok tip-id)
  )
)

(define-public (batch-tip
    (recipients (list 10 principal))
    (amount-each uint)
    (message (optional (string-utf8 256))))
  (let
    (
      (tipper tx-sender)
      (total-amount (* amount-each (len recipients)))
    )
    (asserts! (> amount-each u0) ERR_INVALID_AMOUNT)

    ;; Send tips to each recipient
    (ok (map send-single-tip recipients))
  )
)

(define-private (send-single-tip (recipient principal))
  (send-tip recipient u1000000 none) ;; 0.01 BITF per recipient
)

;; ====================================
;; HTLC ATOMIC SWAP FUNCTIONS
;; ====================================

(define-public (create-htlc
    (htlc-id (buff 32))
    (recipient principal)
    (amount uint)
    (hash-lock (buff 32)))
  (let
    (
      (sender tx-sender)
      (time-lock (+ block-height HTLC_TIMELOCK))
    )
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (is-none (map-get? htlcs { htlc-id: htlc-id })) ERR_HTLC_ALREADY_EXISTS)

    ;; Lock tokens in contract
    (try! (contract-call? TOKEN_CONTRACT transfer
      amount sender (as-contract tx-sender) none))

    ;; Create HTLC
    (map-set htlcs
      { htlc-id: htlc-id }
      {
        sender: sender,
        recipient: recipient,
        amount: amount,
        hash-lock: hash-lock,
        time-lock: time-lock,
        claimed: false,
        refunded: false
      }
    )

    (print {
      event: "htlc-created",
      htlc-id: htlc-id,
      sender: sender,
      recipient: recipient,
      amount: amount,
      time-lock: time-lock
    })
    (ok true)
  )
)

(define-public (claim-htlc (htlc-id (buff 32)) (secret (buff 32)))
  (let
    (
      (htlc (unwrap! (map-get? htlcs { htlc-id: htlc-id }) ERR_HTLC_NOT_FOUND))
      (hash-lock (get hash-lock htlc))
      (secret-hash (sha256 secret))
      (recipient (get recipient htlc))
      (amount (get amount htlc))
    )
    (asserts! (not (get claimed htlc)) ERR_HTLC_EXPIRED)
    (asserts! (not (get refunded htlc)) ERR_HTLC_EXPIRED)
    (asserts! (< block-height (get time-lock htlc)) ERR_HTLC_EXPIRED)
    (asserts! (is-eq secret-hash hash-lock) ERR_INVALID_SECRET)
    (asserts! (is-eq tx-sender recipient) ERR_UNAUTHORIZED)

    ;; Transfer tokens to recipient
    (try! (as-contract (contract-call? TOKEN_CONTRACT transfer
      amount tx-sender recipient none)))

    ;; Mark as claimed
    (map-set htlcs
      { htlc-id: htlc-id }
      (merge htlc { claimed: true })
    )

    (print {
      event: "htlc-claimed",
      htlc-id: htlc-id,
      recipient: recipient,
      amount: amount
    })
    (ok true)
  )
)

(define-public (refund-htlc (htlc-id (buff 32)))
  (let
    (
      (htlc (unwrap! (map-get? htlcs { htlc-id: htlc-id }) ERR_HTLC_NOT_FOUND))
      (sender (get sender htlc))
      (amount (get amount htlc))
    )
    (asserts! (not (get claimed htlc)) ERR_HTLC_EXPIRED)
    (asserts! (not (get refunded htlc)) ERR_HTLC_EXPIRED)
    (asserts! (>= block-height (get time-lock htlc)) ERR_HTLC_NOT_EXPIRED)
    (asserts! (is-eq tx-sender sender) ERR_UNAUTHORIZED)

    ;; Return tokens to sender
    (try! (as-contract (contract-call? TOKEN_CONTRACT transfer
      amount tx-sender sender none)))

    ;; Mark as refunded
    (map-set htlcs
      { htlc-id: htlc-id }
      (merge htlc { refunded: true })
    )

    (print {
      event: "htlc-refunded",
      htlc-id: htlc-id,
      sender: sender,
      amount: amount
    })
    (ok true)
  )
)

;; ====================================
;; READ-ONLY FUNCTIONS
;; ====================================

(define-read-only (get-tip (tip-id uint))
  (map-get? tips { tip-id: tip-id })
)

(define-read-only (get-htlc (htlc-id (buff 32)))
  (map-get? htlcs { htlc-id: htlc-id })
)

(define-read-only (get-tipping-stats)
  (ok {
    total-tips: (var-get total-tips),
    total-volume: (var-get total-tips-volume),
    average-tip: (if (> (var-get total-tips) u0)
      (/ (var-get total-tips-volume) (var-get total-tips))
      u0)
  })
)

(define-read-only (get-tip-counter)
  (ok (var-get tip-counter))
)

;; ====================================
;; LEADERBOARD HELPERS
;; ====================================

(define-map tipper-stats
  { tipper: principal }
  {
    total-sent: uint,
    tip-count: uint
  }
)

(define-map recipient-stats
  { recipient: principal }
  {
    total-received: uint,
    tip-count: uint
  }
)

(define-read-only (get-tipper-stats (tipper principal))
  (map-get? tipper-stats { tipper: tipper })
)

(define-read-only (get-recipient-stats (recipient principal))
  (map-get? recipient-stats { recipient: recipient })
)
