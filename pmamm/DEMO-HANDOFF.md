# PerpGuard demo handoff — trading on the real PREDICT pm-AMM (devnet)

For the demo/burner-wallet team. Everything here is live on Solana devnet now.

## Constants

| Item | Value |
|---|---|
| pm-AMM program | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Collateral mint (PerpGuard test-USDC, 6dp) | `3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR` |
| Canonical mUSDC mint (when faucet reopens) | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` |
| RPC | `https://api.devnet.solana.com` |
| Creator/authority wallet | `A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED` |
| Protocol DAO (fee account) | `4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph` |
| PerpGuard Anchor program (existing submission) | `t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t` |

## Tradeable markets (open now, longest-lived first)

| Key | Question | Ends (UTC) | Market PDA | marketId (for reference-app URL /market/<id>) |
|---|---|---|---|---|
| J3 | Will PerpGuard win PREDICT track? | 2026-12-15 15:31 | `4FCqWBQBNmJbnqJR71efqvQM1f93DQLShP1J1Uyac3Qe` | 428814614915 |
| J2 | BTC above $90k by Dec 15? PerpGuard | 2026-12-15 15:31 | `B7gBLEErM9YGPNBYrYw6daATRmLwxw6pptZFpxjpafnQ` | 797117936997 |
| J1 | SOL above $100 by Dec 15? PerpGuard | 2026-12-15 15:31 | `AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau` | 79172317107 |
| G1 | SOL below $200 Dec 15 | 2026-12-11 14:38 | `3Kbv9nbsYnL2r87RWf1Q64jmkqxTYLkj44CgULzcNDqf` | 294202814469 |
| G2 | SOL $200-$250 Dec 15 | 2026-12-11 14:38 | `ShWe2s5yCZbDiLxXXhMtJzaJhtW55hH6P3R8PhgTcm2` | 716863703006 |
| G3 | SOL above $250 Dec 15 | 2026-12-11 14:38 | `GZ8jDAW2oAeeC2j5ShpegERLPskPoCyhdbTZW4QFy1xt` | 779128460038 |
| L6 | Will the Chiefs win their next game? | 2026-12-11 14:35 | `EFehWqYoCPzsjw3PXDGqCnKHhAfYkrbY3Nc2atAwZthW` | 618268614001 |
| L5 | Solana ETF Dec inflows above $1B? | 2026-12-11 14:35 | `4sq2SuQjFw5bcMCQaPYHv12pLg7bPw7XQmCozxpjiGLj` | 205170789472 |
| L4 | Will GPT-6 be announced by Dec 31? | 2026-12-11 14:35 | `A5UXEsuysxALCnrK1BBwimHJb98dVE2dbMWuQKoXr6pe` | 626513282734 |
| L3 | Will the Lakers win their next game? | 2026-12-11 14:35 | `BX2Zv56Pe9LKvV8L9NZRZ8HjQ76xXAxB5eBZytsujNjT` | 779626126063 |
| L2 | BTC above $120k by Dec 15? PerpGuard | 2026-12-11 14:34 | `EMf1ADeHjjjzgWvDsFEi7ehcrU2fwLXpiDtwyxst3X7E` | 195734685366 |
| L1 | SOL above $250 by Dec 15? PerpGuard | 2026-12-11 14:34 | `C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj` | 3056532664 |
| V1 | vault-launched | 2026-12-09 14:46 | `FsqaKsuFsTrFbev2C7JnxE87t9N4jmTpUYArGSSctj6p` | 33932080021 |

All 19 markets (incl. resolved, for history/claims UI): see TRACTION.md market table. PDAs per market: `yesMint = PDA(["yes", market])`, `noMint = PDA(["no", market])`, `vault = PDA(["vault", market])` under the pm-AMM program — or use the SDK helpers `client.yesMint(market)` etc.

## Funding a burner wallet (<2 min path)

Our collateral is PerpGuard test-USDC; the mint authority is the creator wallet, so funding is a server-side mint (no public faucet dependency):

1. Browser generates a burner `Keypair` (store secret in localStorage; devnet only).
2. `POST /faucet {"wallet":"<burner pubkey>"}` to the PerpGuard faucet server (`pmamm/faucet-server.cjs`, run server-side with the creator keypair; port 8787) → mints **1,000 test-USDC** to the burner's ATA (creates it) and drips **0.02 devnet SOL** if the burner is low. 1 claim/wallet/hour.
3. Burner trades immediately (below). No popups if the demo signs with the burner keypair directly.

Exact on-chain calls the faucet makes (if you prefer to wire your own server): SPL `mintTo(mint=3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR, dest=ATA(burner), authority=creator, amount=1000_000000)` + `SystemProgram.transfer(0.02 SOL)` when needed. The creator keypair lives at `~/workspace/hackathons/solana-perpguard/deploy-keypair.json` — server-side only, never ship to the browser.

Canonical alternative (only for canonical-collateral markets, when the cap lifts): `POST https://pm-amm-devnet.vercel.app/api/faucet {"wallet":...}` → 1,000 mUSDC (+ SOL drip).

## Trading from the browser

**Recommended: bundle the SDK.** `@pm-amm/sdk` ships ESM+CJS+types and works in Next.js/Vite with a `Buffer` polyfill (`globalThis.Buffer = Buffer` before Solana imports). Peer deps (single copy each): `@solana/web3.js@^1.98`, `@anchor-lang/core@^1.0`, `@solana/spl-token@^0.4`.

```ts
import { Connection, PublicKey, Keypair } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";

const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const provider = new AnchorProvider(conn, new Wallet(burnerKeypair), { commitment: "confirmed" });
const client = PmAmmClient.fromProvider(provider,
  new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
  new PublicKey("3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"));

const market = new PublicKey("<market PDA from table>");
// price for UI:
const m = await client.fetchMarket(market);
// L_eff = i80f48ToNumber(m.lZero)*sqrt(endTs-now); price = priceFromReserves(...) from "@pm-amm/sdk/math"
// buy YES with $5 (raw micro-units; minOut via math on 0.98*amount for the 2% fee):
const sig = await client.send.swap(market, "usdcToYes", 5_000000, minOutMicro);
// after resolution:
await client.send.claimWinnings(market);
```

`send.*` auto-prepends compute budget and creates missing ATAs — that is the whole browser trade path. For PerpGuard's guard checks (price band, impact cap, slippage probe), port `pmamm/guard.cjs` logic (it is plain JS over the SDK math; ~80 lines).

**Vanilla-JS fallback (no SDK bundling):** build the swap instruction manually. Discriminator + args: `data = f8c69e91e17587c8 || direction:u8 || amountIn:u64le || minOutput:u64le` (direction: 0=usdcToYes, 1=usdcToNo, 2=yesToUsdc, 3=noToUsdc, 4=yesToNo, 5=noToYes — verify against one SDK-built ix before shipping). Accounts in order (from a live SDK-built `usdcToYes` ix on J1):

| # | Account | Signer | Writable |
|---|---|---|---|
| 0 | trader (burner) | ✓ | ✓ |
| 1 | market PDA | | ✓ |
| 2 | collateral mint `3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR` | | |
| 3 | yesMint PDA | | ✓ |
| 4 | noMint PDA | | ✓ |
| 5 | market vault PDA | | ✓ |
| 6 | trader collateral ATA | | ✓ |
| 7 | trader YES ATA | | ✓ |
| 8 | trader NO ATA | | ✓ |
| 9 | DAO collateral ATA (owner `4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph`, off-curve PDA owner → ATA with allowOwnerOffCurve) | | ✓ |
| 10 | creator collateral ATA (owner = market authority `A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED`) | | ✓ |
| 11 | SPL Token program `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` | | |

Prepend `ComputeBudgetProgram.setComputeUnitLimit(1_400_000)`. Pre-create any missing ATAs (trader YES/NO/collateral; DAO + creator ATAs already exist for our mint). Call `accrue` first if quoting off-chain (reserves are stored at last-accrual L_eff).

## Fees (measured, for the pitch)

2% per USDC↔YES/NO swap, split 50/50 DAO/creator. On 1440.44 test-USDC of verified volume: DAO earned 14.404416, **PerpGuard (creator) earned 14.404417** — exactly 1% each, measured from on-chain balance deltas (`metrics.cjs`). Every external trade on our markets pays PerpGuard 1% automatically.

## Refresh / verify

```bash
cd ~/workspace/hackathons/solana-perpguard/pmamm && node metrics.cjs && node gen-docs.cjs
```
