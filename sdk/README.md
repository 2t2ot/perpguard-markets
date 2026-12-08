# @perpguard/sdk — Guard-as-a-Service client

Typed TypeScript client for **PerpGuard Markets** (Solana devnet program
`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`). It lets any frontend or
integrator run PerpGuard's guard checks **before** asking a user to sign,
build the permissionless TWAP-resolution transaction, and price what it
would cost to manipulate a market's settlement.

## Honest scope

**Today:** client-side pre-trade checks that mirror the on-chain program's
math exactly (same cap arithmetic, same error codes), read-only market/feed
decoding, a `resolve_market` transaction builder, and a documented
manipulation-cost model. The program re-enforces every guard on-chain; the
SDK predicts reverts, it does not replace enforcement.

**Roadmap (not in this version):** a true CPI `check_trade()` instruction so
other Solana programs can enforce PerpGuard guards atomically inside their
own transactions. That needs a program-v2 instruction and is tracked in
`../repo/ROADMAP.md`. Until it lands, Guard-as-a-Service = pre-trade checks
+ tx builders.

## Install (local package)

```bash
cd sdk
npm install        # @solana/web3.js; typescript for building
npm run build      # tsc -> dist/
npm test           # 21 passed, 0 failed (pure guard math, no RPC)
npm run example    # devnet read-only checks + one simulated transaction
```

## API

```ts
import { PerpGuardClient } from "@perpguard/sdk";

const pg = new PerpGuardClient(); // devnet by default

// 1. Pre-trade guard check — mirrors place_bet in lib.rs
const check = await pg.checkTrade({
  market: "GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE",
  side: "YES",
  amountLamports: 50_000_000,
  wallet: "A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED",
});
check.allowed;                 // false if any guard would revert
check.reasons;                 // [{code: "PositionCapExceeded", detail, onChain: true}, ...]
check.caps.maxAdditionalLamports; // headroom before the binding cap
check.lagBps;                  // |spot - TWAP| / TWAP (client-side oracle-lag band)

// 2. Permissionless TWAP resolution crank (unsigned tx; you sign + send)
const res = await pg.resolveWithTwap(market, crankWallet);
res.ready; res.twap; res.reason;
const sim = await pg.connection.simulateTransaction(res.transaction);

// 3. What would it cost to move this market's TWAP by 5%?
const cost = await pg.getManipulationCost(market, 5);
cost.sustainedSeconds; cost.printsNeeded; cost.maxBettableLamports;
```

Pure helpers are exported for RPC-free use: `evaluateTrade(market, feed,
stats, side, amount, now)`, `computeTwap(prints, now, window)`,
`estimateManipulationCost(market, pct)`, `decodeMarket`, `decodeFeed`.

### What `checkTrade` mirrors

| Check | On-chain source | SDK reason code |
|---|---|---|
| Market open & not paused | `place_bet` state check | `MarketNotOpen` |
| Betting cutoff (Clock) | `now < close_time` | `BettingClosed` |
| Absolute max bet | `amount <= max_bet_lamports` | `InvalidAmount` (6011) |
| 30% side-share cap (binds once pool > 4× max bet) | `walletAfter*10000 <= poolAfter*3000` | `PositionCapExceeded` (6012) |
| TWAP sufficiency | `compute_twap` ≥3 prints, span ≥ window/2 | `InsufficientPriceHistory` (client-side pre-check) |
| Feed staleness ≤180s | `FEED_MAX_STALE_SECS` (perps on-chain) | `StaleFeed` (client-side) |
| Oracle-lag band | integrator policy (default 200 bps) | `OracleLagExceeded` (client-side) |

Per-wallet totals come from the on-chain `WalletStats` PDA
(`["stats", market, wallet]`), so the 30% computation uses the same inputs
the program does.

## Verified example run (Dec 8, 2026, devnet)

`npm run example` output (full log: `example-run.log`):

- Judge market decoded live: `"SOL above $60.00 in 2 hours? (Pyth TWAP)"
  state=1 outcome=2 resolvedTwap=$58.9984` — matches the keeper's evening
  log to the fourth decimal. `checkTrade` refuses with
  `MarketNotOpen, BettingClosed, InsufficientPriceHistory, StaleFeed`.
- Whale-cap market: a 0.03 SOL bet against the 0.02 SOL max is refused
  `InvalidAmount` — the same 6011 the chain returned tonight.
- Manipulation cost (5% lift, 300s window): spike must hold 12.5% of window
  weight = 38s sustained, 2 prints, 10,000 lamports of fees; attacker's
  position is separately capped (1 SOL max bet vs 0.1 SOL pool here).
- `resolveWithTwap` + `simulateTransaction` on the judge market reached the
  program and returned `AlreadyResolved (6016)` — the builder is correct and
  the program refused a second resolution, exactly as designed.

## Manipulation-cost model (assumptions, stated)

Under plain TWAP, lifting settlement by `x%` with prints at +40% requires
the spike to hold weight `x/40` of the window. Cost = sustained seconds at
the keeper's 20s cadence × 5,000 lamports per `push_price`. Only the feed
authority can push prices, so this prices an authority-compromise /
sustained-oracle-manipulation scenario — and the bet caps separately bound
what the attacker can extract. Under the keeper's trimmed TWAP a lone spike
is trimmed entirely; under the weighted median the attacker needs >50% of
window weight (see `../pyth-keeper/SMART-TWAP.md`).
