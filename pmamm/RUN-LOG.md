# PerpGuard × pm-AMM — run log (2026-12-08, devnet)

- 14:06 UTC — Found real PREDICT pm-AMM: program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y, SDK @pm-amm/sdk (sparkfun-labs/pm-amm), canonical mUSDC 3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ. Verified program executable on devnet.
- 14:09 — Canonical faucet: 429 daily cap (all wallets, incl. role=player). Mint authority is faucet keypair EftrgEw3B744jSihxjrWcX7pW7Y6WTxBJw7RhrGbU2vi (no public mint).
- 14:13 — Custom-collateral probe: program accepts per-market collateralMint. Minted PerpGuard test-USDC 3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR (6dp).
- 14:17 — WebSocket confirmations broken via VM proxy (EPROTO): built HTTP-polling simulate-first sender (lib.cjs sendPoll).
- 14:20 — SOL scarcity (0.21): Alchemy demo airdrop loop (funder.py) topped creator to ~2.3 SOL over the run.
- 14:23 — Guard layer live-verified: rejected $5 trade at 1088bps impact (>800 cap).
- 14:24 — Root-caused SlippageExceeded: reserves stored at last-accrual L_eff; accrue() required before quoting. Guard v3: accrue → quote → impact cap → simulation-probed slippage floor.
- 14:25 — First guarded swap confirmed: cCKk7F9A… (1 test-USDC → 1.941899 YES).
- 14:25–14:52 — Traction runner: 9 wallets funded, 6 short oracle markets (1500s, strikes from live spot), 36 swaps + 2 sells, 6 long markets, trades.
- 14:38 — Group market LegEndTsMismatch: leg endTs must equal group endTs exactly. Fixed; 3 legs attached.
- 14:42 — Commitment vault: 5 commits (both sides), launched after 240s window, 3 committer claims, 2 trades on launched market.
- 14:52–15:08 — TWAP oracle resolutions S1–S6 (3 samples each, recorded in TRACTION.md), 16 winnings claims, 6 LP residual claims. 6/6 full lifecycles.
- 15:15–15:28 — Wave 2: 24 more swaps on long/group/vault markets + redeemPair (3 pairs → 3 test-USDC).
- 15:31 — Judging-window markets J1–J3 (7-day, to Dec 15) created + seeded trades. 13 markets open at docs generation.
- 15:35 — Metrics verified on-chain: 87 swaps, $1,345.23 volume, DAO fees 13.454416, creator fees 13.454417 (exact 1%/1% split). Incremental update 15:50: 88 swaps, $1,356.23, 13.564416/13.564417.
- Canonical faucet watcher (canonical-watcher.py, 5-min retries) + canonical-lifecycle.cjs armed: auto-runs full canonical lifecycle the moment the faucet reopens. Faucet responses Dec 8: 429 daily cap, later 500 (backend) — still closed at 17:50 EET.
- 17:50 EET — TRACTION.md + DEMO-HANDOFF.md generated (node metrics.cjs && node gen-docs.cjs to refresh).

Full logs: runner*.log, wave2*.log, funder.log, canonical-watcher.log, metrics*.log. Source of truth: state.json (191 confirmed actions).
