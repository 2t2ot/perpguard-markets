# PerpGuard × PREDICT pm-AMM — Integration Notes

**Network:** Solana devnet only. All funds are test assets with no real value.
**Date:** 2026-12-08

## The real pm-AMM

| Item | Value |
|---|---|
| Program ID (devnet + mainnet) | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Canonical devnet collateral (mock USDC) | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (6 dp) |
| SDK | `@pm-amm/sdk` (TypeScript, `PmAmmClient`) + `@solana/web3.js@^1.98`, `@anchor-lang/core@^1.0`, `@solana/spl-token@^0.4` |
| Reference app | https://pm-amm-devnet.vercel.app |
| Faucet (canonical mUSDC) | `POST https://pm-amm-devnet.vercel.app/api/faucet {"wallet":"<pubkey>"}` → 1,000 mUSDC, 1 claim/wallet/hour |

The pm-AMM is a faithful implementation of the Paradigm pm-AMM (Moallemi & Robinson, 2024):
prediction-market pools with time-decaying liquidity `L_eff = L0·√(T−t)` for uniform
loss-versus-rebalancing, continuous LP yield, and permissionless crowd-bootstrapped markets
via Commitment Vaults. PerpGuard uses the pm-AMM as its **core trading engine**: every
PerpGuard prediction market is a real pm-AMM market, every trade is a real pm-AMM `swap`
against pm-AMM pools, liquidity is pm-AMM LP liquidity, and settlement is pm-AMM
`resolveMarket` + `claimWinnings`. Nothing about pricing, pooling, or payout is mocked
or reimplemented.

## Collateral: canonical mUSDC faucet cap → PerpGuard test-USDC on the same program

On 2026-12-08 the canonical mUSDC faucet returned `429 {"error":"The faucet hit its daily
cap — try again in 4 h"}` for every wallet (including `role:"player"` burner claims).
The pm-AMM program takes the collateral mint as a per-market parameter
(`MarketAccount.collateralMint`; the SDK client is constructed with a `collateralMint`),
so PerpGuard minted its own 6-decimal devnet test-USDC and ran the full integration
against the **same real pm-AMM program** with that collateral:

- PerpGuard test-USDC mint: `3swKRxeF…` (full address in `custom-mint.json` / TRACTION.md)
- Mint authority: PerpGuard creator wallet `A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED`

This is a faucet-availability workaround, not a different AMM: identical program,
identical instructions, identical fee flow. The moment the canonical faucet reopens,
the same code runs unchanged with `collateralMint = 3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`
(one constructor argument). A background funder keeps retrying the canonical faucet;
results are recorded in TRACTION.md.

## Instruction flow (what PerpGuard actually calls)

All calls go through the SDK's `client.ix.*` builders composed into transactions with
explicit compute budgets (1.4M CU for market init / swap / launch; 400k default),
because this VM's egress proxy breaks WebSocket confirmations — transactions are
confirmed by HTTP polling (`lib.cjs: sendPoll`, simulate-first so deterministic
failures never burn fees).

| Step | pm-AMM instruction | Notes |
|---|---|---|
| Create market | `initializeMarket` | authority = PerpGuard creator; `initialPriceBps` 100..9900 seeds the opening price |
| Bootstrap liquidity | `depositLiquidity` | creator LP deposit in the same flow (150–200 test-USDC per market) |
| Accrue | `accrue` | permissionless; **required before quoting** — reserves are stored at last-accrual `L_eff`; quoting stale reserves misprices and trips `SlippageExceeded` |
| Trade | `swap` | directions `usdcToYes/usdcToNo/yesToUsdc/noToUsdc`; 2% fee on the USDC leg |
| Group market | `initializeGroupMarket` + `attachLegToGroup` | 3-leg categorical ("SOL price Dec 15 range") |
| Commitment vault | `initializeVault` → `vaultCommit` → `launchVaultMarket` → `claimCommitter` | crowd-bootstrapped market; committers become LPs |
| Resolve | `resolveMarket` | creator-authority only, after `endTs`; fed by PerpGuard's TWAP oracle feeder (below) |
| Claim | `claimWinnings`, `claimLpResiduals` | winners redeem at 1.00 per winning token; LPs reclaim residuals |

## The PerpGuard guard layer (honest scope)

PerpGuard's contribution on top of the pm-AMM is a **pre-trade guard layer** (`guard.cjs`)
that wraps every swap before it is signed. It is client-side risk control — it does not
change pm-AMM pricing or custody, and we claim exactly what it does:

1. **Accrue-then-quote:** calls `accrue` so quotes use current time-decayed reserves.
2. **Market-state checks:** rejects trades on resolved markets or markets inside a
   30-second expiry buffer.
3. **Price band:** rejects trades when the live YES price is outside [2%, 98%]
   (degenerate-pool protection).
4. **Liquidity floor:** rejects trades when pool value `V(P)=L_eff·φ(Φ⁻¹(P))` is below
   a configurable floor (default $10).
5. **Price-impact cap:** computes the post-trade price with `@pm-amm/sdk/math`
   (`estimateSwapOutput` on the fee-aware input `0.98·amountIn`) and rejects trades
   moving price more than 800 bps by default. (Verified live: a $5 trade into a $50
   pool near expiry was rejected at 1,088 bps impact.)
6. **Simulation-probed slippage floor:** the `minOutput` sent on-chain starts at the
   math estimate (1% tolerance) and is stepped down only while the on-chain
   *simulation* returns `SlippageExceeded`, never below 50% of the estimate. This
   keeps a real slippage bound while absorbing float64-vs-fixed-point drift.
7. **ATA/fee-account readiness:** pre-creates YES/NO/collateral ATAs plus the DAO and
   creator fee ATAs (the raw `ix.*` builders do not; missing `dao_usdc`/`user_yes`
   accounts fail swaps with `AccountNotInitialized`).

## Resolution: TWAP oracle feeder

The pm-AMM deliberately has no oracle — the market authority resolves. PerpGuard's
resolution feeder (`runner.cjs: twapPrice`) samples the spot price three times over
~40 seconds (CoinGecko public API) at expiry, averages them (TWAP), and resolves
YES/NO against the strike recorded at market creation. Every resolution in
TRACTION.md records the strike, the three samples, and the TWAP, so any judge can
recompute the outcome. Strikes were set at creation from live spot (±0.2–2%), so
outcomes were genuinely uncertain at trade time.

## Fee mechanics (parity with the 2% creator-fee model)

- Every USDC↔YES/NO swap charges **2% on the USDC leg** (off the input on buys, off
  the curve output on sells). Pure YES↔NO swaps are free.
- The fee splits **50% to the protocol DAO** (`4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph`)
  and **50% to the market creator** — i.e., PerpGuard earns **1% of swap volume** on
  markets it creates, paid automatically to the creator's collateral ATA by the
  program on every trade. No extra setup: creating the market makes PerpGuard the
  fee-earning authority.
- LPs additionally earn continuous yield via the pm-AMM's accrual mechanism
  (`accrue` + `claimLpResiduals`); PerpGuard is the bootstrap LP on its markets and
  also demonstrated a third-party trader LP deposit.
- Measured fees from our actual devnet trades are in TRACTION.md, computed from
  on-chain pre/post token-balance deltas of the DAO and creator accounts
  (`metrics.cjs`), not estimated.

This matches the fee story of competing pm-AMM integrations (2% total, creator
shares the fee) — with the difference that PerpGuard's numbers are measured from
its own confirmed transactions.

## Code map

| File | Purpose |
|---|---|
| `lib.cjs` | HTTP-polling transaction sender (simulate-first), ATA/mint helpers |
| `guard.cjs` | PerpGuard guard layer: accrue, checks, impact cap, slippage probe |
| `runner.cjs` | Resumable end-to-end traction runner (wallets → markets → trades → group → vault → TWAP resolve → claims) |
| `metrics.cjs` | Re-runnable metrics: our vs external activity, volume, DAO/creator fees from on-chain deltas |
| `state.json` | Every confirmed action with signature (source of truth for TRACTION.md) |
| `DEMO-HANDOFF.md` | What the demo/burner-wallet frontend needs |

## Known environment quirks (for reproducibility)

- WebSocket subscriptions fail through this VM's proxy (`EPROTO`); use HTTP polling
  confirmations (`getSignatureStatuses`) — `sendPoll` does this.
- `api.devnet.solana.com` faucet is closed (410); devnet SOL came from the Alchemy
  demo airdrop endpoint with backoff.
- Market duration minimum is 300s on-chain; with clock skew, use ≥900s.
- `depositLiquidity` needs the heavy 1.4M CU budget, not the 400k default.
