# PerpGuard Pyth keeper

Guarded Pyth ingest → on-chain TWAP settlement for PerpGuard Markets (Solana devnet).

## What it does

1. Reads Pyth `PriceUpdateV2` push accounts directly from devnet RPC (SOL/USD, BTC/USD, ETH/USD). No Hermes API key (Hermes returns 401 without one since the Pyth Core cutover).
2. Applies PerpGuard ingest guards G1–G8 (see `GUARDS.md`): receiver ownership, feed-id, full verification, exponent sanity, positivity, staleness ≤180 s, confidence ≤50 bps, ≤5% spike rejection vs rolling median. Failing prints are logged and skipped — never pushed.
3. Pushes accepted prints into PerpGuard's `PriceFeed` via `push_price` (price × 1e6).
4. Settlement stays on-chain: `resolve_market` computes the TWAP (≥3 prints spanning ≥½ window); anyone can crank it. The keeper checks TWAP readiness (G9) locally before cranking and resolves from a non-authority wallet in the cycle run to prove permissionlessness.

## Run

```bash
python3 perpguard_pyth_keeper.py read              # Pyth prices + guard verdicts, no txs
python3 perpguard_pyth_keeper.py cycle             # full cycle: feed + 2 oracle markets + perp-lite + resolve + claims + judge market
python3 perpguard_pyth_keeper.py daemon 20 6       # push guarded prints every 20 s for 6 min (warm a TWAP window)
python3 perpguard_pyth_keeper.py resolve <MARKET_PDA>   # crank a due market (checks G9 first)
```

Requirements: Python 3.10+ (stdlib only), devnet SOL in `../deploy-keypair.json`. A devnet burner keypair for the second bettor is auto-created at `burner-keypair.json` (chmod 600; devnet only — never use for mainnet).

## Files

- `perpguard_pyth_keeper.py` — keeper (read/cycle/daemon/resolve)
- `resume_cycle.py` — Dec 8 recovery run after a service restart interrupted `cycle` (kept for auditability; markets from run 1796739294)
- `GUARDS.md` — the named PerpGuard guard set (G1–G11, P1–P8), quotable
- `evidence.json` — Dec 8 run evidence: tx signatures, Pyth print log, guard rejections, market outcomes, payouts
- `RUN-LOG.md` — human-readable run summary with explorer links
- `README-SECTION.md` — draft oracle-architecture section for the repo README
- `APP-PYTH-PATCH.md` — browser-side Pyth fetch snippet for the demo app (guarded, CoinGecko fallback)
- `cycle.log`, `cycle2.log`, `resume.log` — raw run logs (including two interrupted attempts — kept honest)

## Honest notes

- Devnet Pyth prices are Pyth's devnet prints (SOL ≈ $59.8 on Dec 8, 2026). Settlement is devnet-only.
- One keeper tonight; the design is keeper-agnostic (a bad keeper can withhold prints but cannot move a TWAP beyond its time-weight; resolution needs no keeper at all once prints exist).
- Pyth's BTC/USD devnet feed was ~47.7 h stale during the Dec 8 run and was rejected by guard G6 on every cycle — see `evidence.json`.
