# SCORECARD input — smart TWAP / SDK / roadmap partials (Dec 8, 2026)

For the docs team. Each item: what is **real tonight** (with the receipt)
vs **roadmap** (designed, not deployed). Nothing below claims a deployed
feature that is only designed.

## 1. Smart TWAP keeper layer — REAL (keeper-side), roadmap on-chain

- **Real:** `pyth-keeper/smart_twap.py` (stdlib, importable, additive — the
  hardened keeper's G1–G8 untouched), backtest on tonight's real series
  (`backtest_smart_twap.py` → `smart-twap-backtest.json`), **39/39 tests
  pass** (`test_smart_twap.py`), write-up `pyth-keeper/SMART-TWAP.md`.
- **Headline numbers (real guard-demo spike series, +40% spike $82.5973):**
  plain mean +5.75%, plain TWAP +3.87%, **trimmed TWAP +0.01%,
  weighted-median TWAP +0.00%**. Evening series + injected outlier:
  plain mean +2.35%, trimmed +0.01%. Attempt-1 case (plain TWAP crossed
  the $67.46 strike on-chain at $67.66): trimmed settles $58.87,
  windowed weighted median $58.95 — outcome held.
- **Volatility-adaptive window:** σ from log returns; calm tape → 120s,
  attacked tape → 600s. Sweep: plain-TWAP spike lift 2.38% (180s) →
  1.54% (300s) → 0.69% (600s); trimmed ≤0.03% at every window.
- **Deviation halt:** >1% primary-vs-secondary deviation logs
  `DEVIATION_HALT` and stops resolution pushes. Injected +2% halts;
  aligned +0.3% proceeds; real spike vs keeper median deviates 33.51%
  and halts. Hermes keyless read returned unavailable tonight → live
  second source is the keeper rolling median (by design, stated).
- **Confidence cap:** G7 formalized at 50 bps; all 15 of tonight's SOL
  prints with logged confidence pass (max 4.02 bps); 85 bps rejected.
- **Roadmap:** on-chain trimmed TWAP in `compute_twap` (program v2).
  Tonight settlement remains plain on-chain TWAP; smart TWAP is keeper
  print selection + pre-crank cross-check. Do not claim on-chain trimmed
  settlement.

## 2. Guard-as-a-Service SDK — REAL (client-side), roadmap CPI

- **Real:** `sdk/` TypeScript package `@perpguard/sdk` v0.1.0 —
  `checkTrade` (mirrors `place_bet`: 30% cap with exact integer math,
  max bet, cutoff, TWAP sufficiency, staleness, oracle-lag band; returns
  `{allowed, reasons[], caps, lagBps}`), `resolveWithTwap` (builds the
  permissionless crank tx), `getManipulationCost` (documented weight
  model). **21/21 unit tests pass.**
- **Live example run (devnet, `sdk/example-run.log`):** decoded the judge
  market exactly as the keeper log recorded (resolved NO, TWAP $58.9984);
  whale over-max bet refused `InvalidAmount` (mirrors on-chain 6011);
  simulated resolve reached the program and returned `AlreadyResolved`
  (6016) — builder proven against the deployed program.
- **Roadmap:** true CPI `check_trade()` instruction (program v2). The SDK
  is client-side pre-trade checks + tx builders today; say so.

## 3. Roadmap partials — sim-proven economics, design-only the rest

- **Vault economics (skew fee + dynamic OI cap + insurance cut):**
  formulas specified in `repo/ROADMAP.md` §1 and **proven in sim**:
  `repo/tests/vault-economics.test.js` **24/24 pass** (existing
  `sim.test.js` still 25/25). Not in the deployed program — today's
  on-chain rule remains the flat solvency cap.
- **LP shares:** design only (NAV share mint, utilization-gated
  withdrawals) — ROADMAP §1.
- **YES/NO SPL tokens:** interface design only (per-market outcome mints,
  mint-on-bet, burn-to-redeem parimutuel payout) — ROADMAP §2. Not
  implemented: new solvency surface needs its own audit pass.
- **Session keys:** design only (`SessionGrant` PDA, bounded budget,
  claims stay main-wallet) — ROADMAP §3.
- **Jito bundles / Light Protocol:** rationale documented — ROADMAP §4
  (atomic push+liquidate bundles; ZK compression for bet/stats rent).

## Suggested scorecard lines

- "Settlement robustness: trimmed/median TWAP backtested on live attack
  data — +40% spike moves robust settlement ≤0.01% (plain TWAP +3.87%,
  plain mean +5.75%); keeper-side live, on-chain v2."
- "Developer surface: typed TS SDK with guard pre-flight mirroring
  on-chain error codes, verified against devnet (simulated crank reaches
  program); CPI version on roadmap."
- "Economics: skew-fee + health-based OI cap + insurance fund specified
  and sim-proven (24 tests); SPL outcome tokens and session keys
  designed, not deployed."
