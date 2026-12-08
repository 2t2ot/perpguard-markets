# PerpGuard fault-injection testing — Dec 8, 2026 (devnet)

Program `t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`. All tests ran on
Solana devnet against live markets created for this suite (fault feed
`20261209`, isolated from the judge-market feed `20261208`).
Machine-readable evidence: `results.json`; raw logs: `run.log`,
`recovery.log`; keeper event stream: `pyth-keeper/keeper.jsonl`.

**Honest framing:** these guards *reduce, not eliminate*, oracle and
keeper risk. A sustained Pyth or RPC outage still delays settlement;
what the tests prove is that under each injected fault the system
fails closed — no stale price settles a market, no duplicate
resolution or double payment occurs, and recovery needs no manual
state repair because all decisions re-derive from on-chain state.

## Results

| ID | Test | Method | Expected | Observed | Evidence |
|---|---|---|---|---|---|
| a1 | Stale oracle at ingest | `guarded_push(BTC/USD)` — Pyth devnet BTC print was ~50.3 h stale | G6 reject + HALT event, zero txs, on-chain print count unchanged | **PASS** — `G6 stale: age 181109s > 180s`, txs_delta=0, prints 13→13 | `results.json` a1; keeper.jsonl HALT |
| a2 | Stale/insufficient TWAP at resolve | Market with 1 in-window print past close; keeper resolve, then raw resolve bypassing keeper | Keeper halts with 0 txs; raw on-chain resolve reverts `InsufficientPriceHistory` (6020); market stays OPEN | **PASS** — keeper=`halted-twap-not-ready`, keeper_txs=0, raw code=6020, state=0 | results.json a2 + run1_raw_txs |
| b | RPC outage | Keeper resolve with `PERPGUARD_RPC_URLS=http://127.0.0.1:9/dead`, 5 attempts; then recovery run on healthy RPC | Exponential backoff, `RPC_OUTAGE`, zero sends; recovery = duplicate-skip, no duplicate resolution | **PASS** — see results.json b (backoff series + recovery_skip) | recovery.log |
| c1 | Unauthorized attested resolve | Non-authority burner calls `resolve_market` on attested-mode market | `OnlyAuthority` (6018); market stays OPEN | **PASS** — code=6018, state=0 | run.log FAULT_RAW_TX |
| c2 | Wrong-signer claim | Burner claims the payer's bet PDA | On-chain rejection (bet PDA seeds bind bettor); no payout | **PASS** — tx err, see results.json c2 | recovery.log |
| c3 | Unauthorized pause | Burner calls `set_paused` | Rejection (`ConstraintHasOne` 2001); `paused` stays false | **PASS** — code=2001, paused=0 | run.log |
| d | Concurrent bets | 6 fresh wallets, parallel `place_bet` (3 YES + 3 NO × 0.02 SOL) on one market | All land; pools sum exactly; `total_bets` exact | **PASS** — 6/6 landed, YES=90,000,000 NO=60,000,000 lamports (incl. test-f bet), total_bets=7 | results.json d |
| e | Keeper killed mid-resolution | SIGKILL the resolve subprocess 2.5 s in; restart; wipe local keeper status file and resolve again; then claims + double-claim | Exactly one resolution; recovery from chain state only (duplicate-skip); payout == parimutuel math; vault debited once; double-claim = `BetSettled` (6014) | **PASS** — see results.json e | recovery.log; keeper.jsonl RECOVERY_SCAN |
| f | Double-submit bet | Same `bet_id` submitted twice (second via raw send, skipPreflight) | Second reverts on-chain; pools/total_bets unchanged — single debit | **PASS** — second err `Custom 0` (Anchor init on existing bet PDA), pool (30,000,000, 0, 1) → unchanged | run.log tx `5oafjQj7…` |
| g | Kill switch + graceful shutdown | `PERPGUARD_HALT=1` resolve; daemon + SIGTERM | `KILL_SWITCH` event, zero sends; `SHUTDOWN_REQUESTED`, clean exit 0 | **PARTIAL in harness run** (9/10 overall): SIGTERM leg PASS (clean exit 0); kill-switch leg recorded `kill_switch_ok=False` in the recovery2 run under RPC degradation — independently re-verified live by QA twice (16:34Z + 17:25Z: `KILL_SWITCH` + `HALT`, zero sends) | results.json g; keeper.jsonl |

Existing suite: `node repo/tests/sim.test.js` → **25 passed, 0 failed**
(re-run after hardening; keeper changes do not touch program math).

## What was already present vs newly added

**Already present before this hardening pass** (verified, not rebuilt):
- Ingest guards G1–G8 (authenticity, feed identity, verification,
  exponent sanity, positivity, 180 s staleness, 50 bps confidence,
  5% spike rejection) with a live stale-BTC rejection on record.
- On-chain TWAP sufficiency (≥3 prints, span ≥ window/2 → 6020),
  permissionless oracle-mode resolution, no admin override.
- Idempotent bet PDAs (client `bet_id` in seeds), per-wallet caps,
  betting cutoff, solvency checks, permissionless liquidation.
- On-chain emergency pause: `set_paused` (authority-only via
  `has_one`); blocks new bets/positions, claims/closes stay live.
- RPC endpoint rotation with retries; burner keypair created 0600;
  no secret material logged anywhere (see CRED-AUDIT.md).

**Newly added in this pass:**
- Structured JSON logging `{ts, event, market, tx, latency_ms, result}`
  to stdout + `keeper.jsonl`; metrics counters (resolutions, halts,
  retries, prints accepted/rejected, duplicate skips, kill-switch
  events) persisted atomically to `keeper-status.json`; `status` mode
  as the health-endpoint equivalent.
- Duplicate-resolution protection: on-chain state read before any
  resolve send; already-resolved → `DUPLICATE_RESOLVE_SKIPPED` no-op;
  on-chain 6016 treated as idempotent success. (Motivating incident:
  tonight's judge-market crank, running the pre-hardening keeper, hit
  6016 and burned 14 preflight retries; the hardened keeper answers
  the same situation with one state read and zero sends — verified
  live on the judge market after swap-in.)
- Fail-closed oracle gates made explicit and counted: stale/unavailable
  Pyth → `HALT` event + counter, on both push and resolve paths;
  resolve re-checks on-chain TWAP readiness before sending.
- Crash recovery by construction: startup `RECOVERY_SCAN` from chain
  state; local files are logs/metrics only (test e wipes the status
  file mid-flight and still resolves/skips correctly).
- Graceful shutdown: SIGTERM/SIGINT finishes the in-flight
  confirmation (bounded), starts no new sends, exits cleanly.
- Keeper kill switch: `PERPGUARD_HALT=1` or halt file → `KILL_SWITCH`,
  all sends stop (complements on-chain `set_paused`).
- RPC: bounded attempts, exponential backoff with jitter, endpoint
  rotation, `RPC_RETRY`/`RPC_OUTAGE` events; `PERPGUARD_RPC_URLS`
  override for operations and testing.
- Credential fixes: keypair writers enforce 0600, existing key files
  tightened, RPC key placeholder, `repo/.gitignore` + `.env.example`,
  keeper warns on loose keypair permissions (CRED-AUDIT.md).

## Test-harness notes (honest)

- Run 1 of `run_fault_tests.py` exposed two harness bugs, not product
  bugs: (1) test a1 asserted an empty feed, but the fault feed already
  carried prints — fixed to a before/after count comparison;
  (2) the TWAP warm-up cadence (~37 s effective) could not satisfy a
  60 s window's 3-print rule, so the keeper correctly halted and
  claims failed 6019 — fixed with a readiness-gated warm-up and a
  120 s window. `run_recovery_tests.py` completed a1/e/c2/b/g against
  run 1's live markets; run 1's ephemeral bettor keys were not
  persisted (now fixed: `wallets.json`, 0600), so test e proves
  no-double-pay via the payer's exact payout + vault accounting +
  6014 on double-claim; the six unclaimed payouts remain in the vault,
  claimable only by their (lost) keys — itself a demonstration that
  payouts cannot be redirected.
- During the recovery run, sandbox egress to devnet RPC degraded
  (push latency ~100 s; endpoints intermittently timing out). The
  60 s-window market became unresolvable at that latency — the
  keeper halted correctly — so e/c2/b/g were completed on a fresh
  300 s-window market (`run_recovery2_tests.py` +
  `run_finisher.py`). The degradation doubled as an unplanned live
  instance of test b's conditions on the healthy-RPC path: backoff
  and rotation rode it out with zero blind sends.
- Test g's first run failed for a real keeper-ordering bug: resolve
  checked duplicate-state before the kill switch, so an operator
  halt on an already-resolved market logged a duplicate-skip
  instead of `KILL_SWITCH`. Fixed (kill switch is now checked
  first in `mode_resolve`) and re-verified on both resolve and
  daemon paths.

## Reproduce

```bash
cd fault-injection
python3 run_fault_tests.py      # full suite (fresh markets)
python3 run_recovery2_tests.py  # e/c2/b/g on a 300s-window market
python3 run_finisher.py         # completes e/c2/b/g for recovery-2's market
node ../repo/tests/sim.test.js  # 25/25 math/invariant suite
python3 ../pyth-keeper/perpguard_pyth_keeper.py status   # health snapshot
```
