# Demo wiring report — real pm-AMM browser trading (Dec 8, 2026)

**Live:** https://2t2ot.github.io/perpguard-markets/app/index.html (commit e36674c1ce47, Pages md5-verified against local build)
**Backup of pre-change page:** repo/app/index.backup.html

## What shipped in repo/app/index.html
- **Trade on the real pm-AMM panel**: all 19 PerpGuard pm-AMM markets (J1–J3 to Dec 15 first, 13 open + 6 resolved) decoded live from devnet via getMultipleAccountsInfo (name, YES/NO price from pool reserves, pool value, status, expiry, collateral badge, Explorer + reference-app /market/<id> links). Top-6 canonical mUSDC markets from the reference-app ecosystem listed separately, prices live.
- **Browser swap (hand-rolled, web3.js only — no SDK bundle)**: Market decode, pm-AMM pricing math ported from @pm-amm/sdk/math, 12-account swap ix + accrue + claim_winnings built manually (matches DEMO-HANDOFF account table). Flow: accrue → fresh quote → guard check → idempotent ATA creates → simulation-probed slippage floor (≥50% of estimate) → sign (burner in-tab keypair or Phantom/Solflare) → HTTP-polling confirm. Buy, sell, and claim-winnings all wired.
- **PerpGuard guard layer (visible)**: slippage-cap selector, max-trade cap selector, 800 bps price-impact cap from live pool math, price band [2%,98%], $10 liquidity floor, resolved/expiry rejection, balance checks, liquidity-depth + time-to-expiry badges, live ALLOWED/BLOCKED verdict, "💥 Try to break the guard ($500)" demo button.
- **ATTACK BLOCKED panel**: 3 live guard-demo proofs with explorer receipts — whale cap (InvalidAmount 6011 + PositionCapExceeded 6012, within-cap bet allowed), stale/insufficient resolve blocked (6020) + live Pyth G6 status line, +40% spike blunted by TWAP ($82.13 print → $67.66 settlement, +15.2% vs +40%; honest margin note). Pyth-evidence fallback rows remain in build script if guard-demo data is absent.
- **Metrics ticking**: pm-AMM strip (markets/open, live pool value, resolved, swaps, volume, DAO+creator fees) + 30s auto-refresh + "updated Xs ago" pill. Snapshot numbers labeled "as of" (94 swaps, $1,439.23 volume, $14.39+$14.39 fees at 18:00 EET build).
- **Zero broken states**: every panel has loading / live / labeled-snapshot / empty states; NaN-guarded formatters; disabled buttons carry reasons; RPC failure during execution shows an honest error card (observed live in QA).

## Test evidence (devnet, real signatures)
- Manual-ix buy (harness): 2F9HNn96JyeD8AzemFQFHLSBsP4M5Y3quKjeqWeWdAxWfViAKeAKSZWSUtnpzjPtG6ZqZ7mt9Eacq9ArjC1drL8c ($2 YES, L1)
- Manual-ix sell: 4cEj3BsTXxKbNuk1GWQxGQ4WduFNAu8HW7EHTNWSCBRMgykUQg7nA6BqAvBizyccuvuWf9qRY13nqJQ9K7tBW6tz (est $0.5306 vs actual $0.5290)
- **Page-code swap (pmExec in index.html, headless)**: 3sV1dGY8Xi7ksDUz844kdR43pdLShPruZejBcrK5Yc5Mkwe6uuoq72Wx2V4rW7dGTfgJALYsZwuuyhiSTNAY8RkA ($1 YES, J1; YES balance 2.22914 after)
- Claim ix simulation OK on resolved S1 (amount=1, SDK default semantics)
- Headless page QA: renders, guard BLOCKED at $500 (cap + 3,633 bps impact), ALLOWED at $5, no NaN/undefined, all element IDs resolve, JS syntax checked

## Honest limits of the burner path
- Canonical mUSDC faucet (pm-amm-devnet.vercel.app/api/faucet, CORS open) returned HTTP 500 at test time (daily cap) — button wired, error surfaced honestly in UI; it becomes the self-serve funding path for canonical markets when the cap lifts.
- PerpGuard test-USDC mint authority is server-side (team faucet-server.cjs); a static GitHub Pages demo cannot host it and keys are never embedded. Burners get live prices/quotes/guards instantly and trade canonical markets when the faucet is up; any test-USDC-holding wallet trades our 13 open markets directly. This is stated in the UI funding section.
- VM-side devnet RPC is 429-prone; page degrades to labeled snapshots and retries on the 30s tick. Judge-side browsers on normal networks should see the fast path.
