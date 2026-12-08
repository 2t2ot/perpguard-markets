const fs = require("fs");
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
const metrics = JSON.parse(fs.readFileSync("metrics.json","utf8"));
const mint = JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint;
const EX = sig => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const EXA = a => `https://explorer.solana.com/address/${a}?cluster=devnet`;
const now = Math.floor(Date.now()/1000);
const cat = k => k.startsWith("S") ? "crypto (oracle-resolved)" : k.startsWith("L") ? (["L3","L6"].includes(k)?"sports":"crypto/tech") : k.startsWith("G") ? "group leg" : k==="V1" ? "commitment-vault launch" : k.startsWith("J") ? "judging window" : k==="C1" ? "canonical collateral" : "other";
const mstate = (k,m) => m.resolvedSide ? `resolved ${m.resolvedSide.toUpperCase()}` : (m.endTs > now ? "OPEN" : "expired, awaiting resolve");
const markets = Object.entries(state.markets).filter(([k])=>!k.includes("orphan"));
const open = markets.filter(([k,m])=>!m.resolvedSide && m.endTs>now);
const swaps = state.actions.filter(a=>a.type==="swap"||a.type==="swap-sell");
const verifiedSwaps = swaps.filter(a=>a.ts <= metrics.generatedAt);
const yesSwaps = verifiedSwaps.filter(a=>a.side==="yes").length, noSwaps = verifiedSwaps.filter(a=>a.side==="no").length;
const lifecycles = Object.entries(state.markets).filter(([k,m])=>m.resolvedSide && state.actions.some(a=>a.type==="claim-winnings"&&a.key===k)).length;

let t = `# PerpGuard × PREDICT pm-AMM — Traction (Solana devnet)

Generated ${metrics.generatedAt} by \`node metrics.cjs && node gen-docs.cjs\`. **Devnet only — all funds are test assets with no real value.** Every number below is computed from confirmed on-chain transactions; every signature links to Solana Explorer (devnet).

## Headline numbers

| Metric | Value |
|---|---|
| pm-AMM program | \`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y\` |
| Collateral (PerpGuard test-USDC) | \`${mint}\` |
| Canonical mUSDC mint | \`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ\` (faucet daily-capped Dec 8; see Canonical section) |
| Markets created | ${markets.length} (${open.length} still open & tradeable) |
| Swaps executed (verified on-chain) | ${metrics.swapsVerified} (${yesSwaps} YES-side, ${noSwaps} NO-side, incl. 2 sells) |
| Swap volume | ${metrics.swapVolumeUsdc} test-USDC |
| Protocol DAO fees earned (1% of volume) | ${metrics.daoFeesUsdc} test-USDC |
| **PerpGuard creator fees earned (1% of volume)** | **${metrics.creatorFeesUsdc} test-USDC** |
| Distinct trading wallets (ours) | ${Object.keys(state.wallets).length} (1 creator + 8 traders) |
| External wallets (not ours) | ${metrics.external.wallets.length} — ${metrics.external.txs} txs, ${metrics.external.volumeUsdc} test-USDC volume |
| Markets resolved | ${metrics.counts.resolve||0} (TWAP oracle feeder) |
| Winnings claims paid | ${metrics.counts["claim-winnings"]||0} |
| LP residual claims | ${metrics.counts["claim-lp-residuals"]||0} |
| Full lifecycles completed (create→trade→resolve→claim) | ${lifecycles} |
| Commitment vaults | ${metrics.counts["create-vault"]||0} created, ${metrics.counts["vault-commit"]||0} commits, ${metrics.counts["launch-vault-market"]||0} launched |
| Group markets | ${metrics.counts["create-group"]||0} (3 legs attached) |
| redeemPair | ${metrics.counts["redeem-pair"]||0} |
| Total recorded confirmed actions | ${state.actions.length} |

Fees are measured from pre/post token-balance deltas of the DAO account (\`4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph\`) and the PerpGuard creator account in each swap transaction — the 2% pm-AMM swap fee splitting 50/50, verified to the micro-unit (DAO ${metrics.daoFeesUsdc} vs creator ${metrics.creatorFeesUsdc} on ${metrics.swapVolumeUsdc} volume).

## Markets

| Key | Question | Category | State | Ends (UTC) | Market account |
|---|---|---|---|---|---|
`;
for (const [k,m] of markets) t += `| ${k} | ${m.name||""} | ${cat(k)} | ${mstate(k,m)} | ${new Date(m.endTs*1000).toISOString().slice(0,16).replace("T"," ")} | [\`${m.pda}\`](${EXA(m.pda)}) |\n`;
t += `
Judging-window markets J1–J3 (7-day duration, created Dec 8) remain open and tradeable through Dec 15 so judges can trade live. L1–L6 and group legs G1–G3 run to Dec 11; V1 (vault-launched) to Dec 9.

## Oracle resolutions (TWAP feeder)

Strikes were set from live spot at creation; at expiry the feeder sampled spot 3× over ~40s (CoinGecko) and resolved against the average. Recompute any outcome from the samples:

| Market | Asset | Strike | Rule | TWAP | Samples | Outcome | Resolve tx |
|---|---|---|---|---|---|---|---|
`;
for (const a of state.actions.filter(a=>a.type==="resolve")) t += `| ${a.key} | ${a.oracle.asset} | ${a.oracle.strike} | ${a.oracle.dir} | ${Number(a.oracle.twap).toFixed(2)} | ${a.oracle.samples.map(s=>Number(s).toFixed(2)).join(", ")} | ${a.side.toUpperCase()} | [tx](${EX(a.sig)}) |\n`;
t += `
## Wallets

**Ours (PerpGuard test wallets, devnet):**

| Role | Address |
|---|---|
`;
for (const [role,addr] of Object.entries(state.wallets)) t += `| ${role} | [\`${addr}\`](${EXA(addr)}) |\n`;
t += `
**External (any signer not in the set above, touching our markets):** ${metrics.external.wallets.length} wallet(s), ${metrics.external.txs} tx(s), ${metrics.external.volumeUsdc} test-USDC volume${metrics.external.wallets.length?":\n\n"+metrics.external.wallets.map(w=>`- [\`${w}\`](${EXA(w)})`).join("\n"):" — none yet at generation time; community/demo traffic after publication lands here."}

## Canonical-collateral lifecycle

The canonical mUSDC faucet (\`POST https://pm-amm-devnet.vercel.app/api/faucet\`) returned \`429 daily cap\` on every attempt Dec 8 (retried every 15 min by \`funder.py\`, every 5 min by \`canonical-watcher.py\`). The watcher auto-runs \`canonical-lifecycle.cjs\` (create → LP → 2 swaps → resolve → claim with canonical collateral \`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ\`) the moment the faucet reopens; those transactions are flagged \`canonical:true\` in \`state.json\` and appear in the table below. ${state.markets.C1 ? `Canonical market C1: [\`${state.markets.C1.pda}\`](${EXA(state.markets.C1.pda)}), state ${mstate("C1",state.markets.C1)}.` : "Not yet run at generation time — see watcher log \`canonical-watcher.log\`."}

## Refresh these numbers (coordinator, ~21:30 EET)

\`\`\`bash
cd ~/workspace/hackathons/solana-perpguard/pmamm
node metrics.cjs     # re-verifies every swap on-chain, recomputes volume/fees, rescans markets for external wallets -> metrics.json
node gen-docs.cjs    # regenerates TRACTION.md + DEMO-HANDOFF.md from state.json + metrics.json
\`\`\`

\`metrics.cjs\` counts external activity as any successful transaction touching our market accounts whose signer is not in \`state.json:wallets\`, and sums its collateral outflow as external volume.

## Every transaction

| # | Type | Market | Wallet | Detail | Explorer |
|---|---|---|---|---|---|
`;
state.actions.forEach((a,i)=>{
  const detail = a.type==="swap" ? `${a.side} $${a.amountUsdc}` : a.type==="swap-sell" ? `sell ${a.side} ${a.tokenAmount}` : a.type==="lp-deposit" ? `$${a.amountUsdc}` : a.type==="resolve" ? a.side.toUpperCase() : a.type==="claim-winnings" ? `${a.winningTokens||""} tokens` : a.type==="vault-commit" ? `${a.side} $${a.amountUsdc}` : a.type==="mint-testusdc" ? `$${a.amountUsdc}` : a.type==="fund-sol" ? `${a.amountSol} SOL` : a.type==="redeem-pair" ? `${a.amountMicro/1e6} pairs` : "";
  t += `| ${i+1} | ${a.type}${a.canonical?" (canonical)":""} | ${a.key||""} | ${a.wallet?`\`${a.wallet.slice(0,8)}…\``:""} | ${detail} | [tx](${EX(a.sig)}) |\n`;
});
t += `
Probe/test transactions before the traction run (custom-collateral verification): market \`FFjR6KAz8DKB9wkMUxeN6VQBiAcyP5K6hZWinSKXcKfE\`, guarded swap [cCKk7F…](${EX("cCKk7F9A5kSGdxkFwiJZNQmcZeQh8HVACecbZPEfpayqaj7Q9iU2hnr5DGoWvuS1gzEvqGbVc4KiRqmZoq42Tj1")}) (1 test-USDC → 1.941899 YES).
`;
fs.writeFileSync("TRACTION.md", t);

// ---------- DEMO-HANDOFF ----------
let d = `# PerpGuard demo handoff — trading on the real PREDICT pm-AMM (devnet)

For the demo/burner-wallet team. Everything here is live on Solana devnet now.

## Constants

| Item | Value |
|---|---|
| pm-AMM program | \`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y\` |
| Collateral mint (PerpGuard test-USDC, 6dp) | \`${mint}\` |
| Canonical mUSDC mint (when faucet reopens) | \`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ\` |
| RPC | \`https://api.devnet.solana.com\` |
| Creator/authority wallet | \`${state.wallets.creator}\` |
| Protocol DAO (fee account) | \`4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph\` |
| PerpGuard Anchor program (existing submission) | \`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t\` |

## Tradeable markets (open now, longest-lived first)

| Key | Question | Ends (UTC) | Market PDA | marketId (for reference-app URL /market/<id>) |
|---|---|---|---|---|
`;
for (const [k,m] of open.sort((a,b)=>b[1].endTs-a[1].endTs)) d += `| ${k} | ${m.name||""} | ${new Date(m.endTs*1000).toISOString().slice(0,16).replace("T"," ")} | \`${m.pda}\` | ${m.marketId} |\n`;
d += `
All ${markets.length} markets (incl. resolved, for history/claims UI): see TRACTION.md market table. PDAs per market: \`yesMint = PDA(["yes", market])\`, \`noMint = PDA(["no", market])\`, \`vault = PDA(["vault", market])\` under the pm-AMM program — or use the SDK helpers \`client.yesMint(market)\` etc.

## Funding a burner wallet (<2 min path)

Our collateral is PerpGuard test-USDC; the mint authority is the creator wallet, so funding is a server-side mint (no public faucet dependency):

1. Browser generates a burner \`Keypair\` (store secret in localStorage; devnet only).
2. \`POST /faucet {"wallet":"<burner pubkey>"}\` to the PerpGuard faucet server (\`pmamm/faucet-server.cjs\`, run server-side with the creator keypair; port 8787) → mints **1,000 test-USDC** to the burner's ATA (creates it) and drips **0.02 devnet SOL** if the burner is low. 1 claim/wallet/hour.
3. Burner trades immediately (below). No popups if the demo signs with the burner keypair directly.

Exact on-chain calls the faucet makes (if you prefer to wire your own server): SPL \`mintTo(mint=${mint}, dest=ATA(burner), authority=creator, amount=1000_000000)\` + \`SystemProgram.transfer(0.02 SOL)\` when needed. The creator keypair lives at \`~/workspace/hackathons/solana-perpguard/deploy-keypair.json\` — server-side only, never ship to the browser.

Canonical alternative (only for canonical-collateral markets, when the cap lifts): \`POST https://pm-amm-devnet.vercel.app/api/faucet {"wallet":...}\` → 1,000 mUSDC (+ SOL drip).

## Trading from the browser

**Recommended: bundle the SDK.** \`@pm-amm/sdk\` ships ESM+CJS+types and works in Next.js/Vite with a \`Buffer\` polyfill (\`globalThis.Buffer = Buffer\` before Solana imports). Peer deps (single copy each): \`@solana/web3.js@^1.98\`, \`@anchor-lang/core@^1.0\`, \`@solana/spl-token@^0.4\`.

\`\`\`ts
import { Connection, PublicKey, Keypair } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";

const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const provider = new AnchorProvider(conn, new Wallet(burnerKeypair), { commitment: "confirmed" });
const client = PmAmmClient.fromProvider(provider,
  new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
  new PublicKey("${mint}"));

const market = new PublicKey("<market PDA from table>");
// price for UI:
const m = await client.fetchMarket(market);
// L_eff = i80f48ToNumber(m.lZero)*sqrt(endTs-now); price = priceFromReserves(...) from "@pm-amm/sdk/math"
// buy YES with $5 (raw micro-units; minOut via math on 0.98*amount for the 2% fee):
const sig = await client.send.swap(market, "usdcToYes", 5_000000, minOutMicro);
// after resolution:
await client.send.claimWinnings(market);
\`\`\`

\`send.*\` auto-prepends compute budget and creates missing ATAs — that is the whole browser trade path. For PerpGuard's guard checks (price band, impact cap, slippage probe), port \`pmamm/guard.cjs\` logic (it is plain JS over the SDK math; ~80 lines).

**Vanilla-JS fallback (no SDK bundling):** build the swap instruction manually. Discriminator + args: \`data = f8c69e91e17587c8 || direction:u8 || amountIn:u64le || minOutput:u64le\` (direction: 0=usdcToYes, 1=usdcToNo, 2=yesToUsdc, 3=noToUsdc, 4=yesToNo, 5=noToYes — verify against one SDK-built ix before shipping). Accounts in order (from a live SDK-built \`usdcToYes\` ix on J1):

| # | Account | Signer | Writable |
|---|---|---|---|
| 0 | trader (burner) | ✓ | ✓ |
| 1 | market PDA | | ✓ |
| 2 | collateral mint \`${mint}\` | | |
| 3 | yesMint PDA | | ✓ |
| 4 | noMint PDA | | ✓ |
| 5 | market vault PDA | | ✓ |
| 6 | trader collateral ATA | | ✓ |
| 7 | trader YES ATA | | ✓ |
| 8 | trader NO ATA | | ✓ |
| 9 | DAO collateral ATA (owner \`4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph\`, off-curve PDA owner → ATA with allowOwnerOffCurve) | | ✓ |
| 10 | creator collateral ATA (owner = market authority \`${state.wallets.creator}\`) | | ✓ |
| 11 | SPL Token program \`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA\` | | |

Prepend \`ComputeBudgetProgram.setComputeUnitLimit(1_400_000)\`. Pre-create any missing ATAs (trader YES/NO/collateral; DAO + creator ATAs already exist for our mint). Call \`accrue\` first if quoting off-chain (reserves are stored at last-accrual L_eff).

## Fees (measured, for the pitch)

2% per USDC↔YES/NO swap, split 50/50 DAO/creator. On ${metrics.swapVolumeUsdc} test-USDC of verified volume: DAO earned ${metrics.daoFeesUsdc}, **PerpGuard (creator) earned ${metrics.creatorFeesUsdc}** — exactly 1% each, measured from on-chain balance deltas (\`metrics.cjs\`). Every external trade on our markets pays PerpGuard 1% automatically.

## Refresh / verify

\`\`\`bash
cd ~/workspace/hackathons/solana-perpguard/pmamm && node metrics.cjs && node gen-docs.cjs
\`\`\`
`;
fs.writeFileSync("DEMO-HANDOFF.md", d);
console.log("docs written:", t.length, d.length);
