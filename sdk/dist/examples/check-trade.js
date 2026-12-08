"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * PerpGuard SDK example — devnet, read-only + one simulated transaction.
 * Run: npm run example
 *
 * 1. checkTrade against the Dec 8 judge market (resolved NO at 18:36 EET):
 *    the SDK must refuse with on-chain reasons, not crash.
 * 2. checkTrade against the guard-demo whale-cap market: an over-max bet is
 *    refused (InvalidAmount, the same 6011 the chain returned tonight).
 * 3. getManipulationCost for a 5% TWAP lift.
 * 4. resolveWithTwap builds the crank tx; simulateTransaction proves the
 *    builder reaches the program (the judge market answers AlreadyResolved).
 */
const web3_js_1 = require("@solana/web3.js");
const index_1 = require("../src/index");
const JUDGE_MARKET = "GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE";
const WHALE_MARKET = "5wjFjHq6xDesveTxAYX24afrenCTJy94bgYdZhLXRRm9";
const PAYER = "A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED";
const BURNER = "J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3";
async function main() {
    const pg = new index_1.PerpGuardClient();
    console.log("== 1. checkTrade: judge market (resolved) ==");
    const judge = await pg.checkTrade({
        market: JUDGE_MARKET, side: "YES", amountLamports: 50_000_000, wallet: PAYER,
    });
    console.log(`market: "${judge.market.question}" state=${judge.market.state} ` +
        `outcome=${judge.market.outcome} resolvedTwap=$${judge.market.resolvedTwap.toFixed(4)}`);
    console.log(`allowed=${judge.allowed} reasons=${judge.reasons.map((r) => r.code).join(", ")}`);
    console.log(`caps: maxBet=${judge.caps.maxBetLamports} shareAfter=${judge.caps.shareAfterBps}bps ` +
        `lagBps=${judge.lagBps?.toFixed(1)} twap=$${judge.twap?.toFixed(4)} spot=$${judge.spot?.toFixed(4)}`);
    console.log("\n== 2. checkTrade: whale-cap market, 0.03 SOL over the 0.02 max ==");
    const whale = await pg.checkTrade({
        market: WHALE_MARKET, side: "YES", amountLamports: 30_000_000, wallet: BURNER,
    });
    console.log(`allowed=${whale.allowed} reasons=${whale.reasons.map((r) => `${r.code} (${r.detail})`).join("; ")}`);
    console.log(`maxAdditional=${whale.caps.maxAdditionalLamports} lamports`);
    console.log("\n== 3. getManipulationCost: 5% TWAP lift on the judge market ==");
    const cost = await pg.getManipulationCost(JUDGE_MARKET, 5);
    console.log(`spike must hold ${cost.requiredSpikeWeightPct.toFixed(1)}% of window weight ` +
        `= ${cost.sustainedSeconds}s sustained, ${cost.printsNeeded} prints, ` +
        `fees ${cost.txFeesLamports} lamports; attacker max position ${cost.maxBettableLamports} lamports ` +
        `vs pool ${cost.poolAtRiskLamports} lamports`);
    console.log(`model: ${cost.model}`);
    console.log("\n== 4. resolveWithTwap + simulate (judge market) ==");
    const res = await pg.resolveWithTwap(JUDGE_MARKET, BURNER);
    console.log(`ready=${res.ready} — ${res.reason}`);
    const { blockhash } = await pg.connection.getLatestBlockhash("confirmed");
    res.transaction.recentBlockhash = blockhash;
    const sim = await pg.connection.simulateTransaction(res.transaction);
    console.log(`simulation err=${JSON.stringify(sim.value.err)}`);
    for (const line of (sim.value.logs ?? []).slice(0, 6))
        console.log(`  ${line}`);
    console.log("AlreadyResolved (6016) is the expected answer: the tx builder " +
        "reached the program, and the program correctly refused a second resolution.");
    const pk = new web3_js_1.PublicKey(JUDGE_MARKET);
    console.log(`\nexplorer: https://explorer.solana.com/address/${pk.toBase58()}?cluster=devnet`);
}
main().catch((e) => {
    console.error(e);
    process.exit(1);
});
