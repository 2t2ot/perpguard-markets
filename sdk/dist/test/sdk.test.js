"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * SDK unit tests — pure guard math, no RPC. Run: npm test
 * Mirrors the on-chain cases proven live tonight (guard-demo):
 * 6011 InvalidAmount over max bet, 6012 PositionCapExceeded at 33.3%,
 * within-cap bet allowed, cutoff, TWAP sufficiency, manipulation cost.
 */
const web3_js_1 = require("@solana/web3.js");
const index_1 = require("../src/index");
let pass = 0, fail = 0;
function check(name, cond, detail = "") {
    if (cond) {
        pass++;
        console.log(`PASS  ${name}${detail ? "  (" + detail + ")" : ""}`);
    }
    else {
        fail++;
        console.log(`FAIL  ${name}${detail ? "  (" + detail + ")" : ""}`);
    }
}
const SOL = 1000000000n;
const NOW = 1_800_000_000;
function market(over = {}) {
    return {
        address: web3_js_1.PublicKey.default, authority: web3_js_1.PublicKey.default, marketId: 1n,
        kind: 0, resolveMode: 0, question: "SOL above $60?", feed: web3_js_1.PublicKey.default,
        closeTime: NOW + 3600, maxBetLamports: 20000000n, twapWindowSecs: 300,
        thresholdPrice: 60, thresholdIsAbove: true, state: 0, paused: false,
        outcome: 0, yesPoolLamports: 100000000n, noPoolLamports: 50000000n,
        openNotionalLamports: 0n, totalBets: 6n, resolvedTwap: 0, ...over,
    };
}
function feed(prints) {
    return { address: web3_js_1.PublicKey.default, feedId: 1n, prints: prints.map(([ts, price]) => ({ ts, price })) };
}
const freshFeed = feed([[NOW - 280, 59.0], [NOW - 200, 59.1], [NOW - 120, 59.05], [NOW - 40, 59.2], [NOW - 5, 59.15]]);
const noStats = { exists: false, yesTotalLamports: 0n, noTotalLamports: 0n };
// within-cap bet allowed (tonight: 0.008 SOL at 25.9% share succeeded)
{
    const r = (0, index_1.evaluateTrade)(market(), freshFeed, { exists: true, yesTotalLamports: 20000000n, noTotalLamports: 0n }, "YES", 8000000n, NOW);
    check("within-cap bet allowed", r.allowed, `share ${r.caps.shareAfterBps}bps`);
}
// over absolute max -> InvalidAmount (tonight: 0.03 > 0.02 max, error 6011)
{
    const r = (0, index_1.evaluateTrade)(market(), freshFeed, noStats, "YES", 30000000n, NOW);
    check("over-max bet refused InvalidAmount", !r.allowed && r.reasons.some((x) => x.code === "InvalidAmount"));
}
// 33.3% share -> PositionCapExceeded (tonight: error 6012)
{
    const m = market({ yesPoolLamports: 100000000n });
    const r = (0, index_1.evaluateTrade)(m, freshFeed, { exists: true, yesTotalLamports: 20000000n, noTotalLamports: 0n }, "YES", 20000000n, NOW);
    check("33.3% share refused PositionCapExceeded", !r.allowed && r.reasons.some((x) => x.code === "PositionCapExceeded"), `share ${r.caps.shareAfterBps}bps`);
}
// exactly 30% allowed
{
    const m = market({ yesPoolLamports: 80000000n, maxBetLamports: 20000000n });
    const r = (0, index_1.evaluateTrade)(m, freshFeed, { exists: true, yesTotalLamports: 10000000n, noTotalLamports: 0n }, "YES", 20000000n, NOW);
    check("exactly 30% share allowed", r.allowed, `share ${r.caps.shareAfterBps}bps`);
}
// small pool: 30% rule does not bind at/below 4x max bet
{
    const m = market({ yesPoolLamports: 10000000n, maxBetLamports: 5n * SOL });
    const r = (0, index_1.evaluateTrade)(m, freshFeed, noStats, "YES", 5n * SOL, NOW);
    check("small pool uses absolute cap only", r.allowed && !r.caps.capApplies);
}
// cutoff
{
    const r = (0, index_1.evaluateTrade)(market({ closeTime: NOW - 1 }), freshFeed, noStats, "YES", 1000000n, NOW);
    check("bet at/after close refused BettingClosed", !r.allowed && r.reasons.some((x) => x.code === "BettingClosed"));
}
// paused / resolved
{
    const r = (0, index_1.evaluateTrade)(market({ paused: true }), freshFeed, noStats, "YES", 1000000n, NOW);
    check("paused market refused MarketNotOpen", !r.allowed && r.reasons.some((x) => x.code === "MarketNotOpen"));
}
// zero amount
{
    const r = (0, index_1.evaluateTrade)(market(), freshFeed, noStats, "YES", 0n, NOW);
    check("zero amount refused", !r.allowed);
}
// maxAdditional headroom: fresh wallet, pool 0.1 SOL, maxBet 0.02 -> capped by maxBet
{
    const r = (0, index_1.evaluateTrade)(market(), freshFeed, noStats, "YES", 1000000n, NOW);
    check("maxAdditional = maxBet for fresh wallet in deep pool", r.caps.maxAdditionalLamports === 20000000n, `${r.caps.maxAdditionalLamports}`);
}
// maxAdditional headroom: wallet at 0.02 of 0.1 pool; 30% rule: x <= (0.1*0.3-0.02)/0.7 = 0.0142857 SOL
{
    const r = (0, index_1.evaluateTrade)(market(), freshFeed, { exists: true, yesTotalLamports: 20000000n, noTotalLamports: 0n }, "YES", 1000000n, NOW);
    check("maxAdditional respects 30% headroom", r.caps.maxAdditionalLamports === 14285714n, `${r.caps.maxAdditionalLamports}`);
}
// TWAP sufficiency mirrors on-chain
{
    check("twap null below 3 prints", (0, index_1.computeTwap)(freshFeed.prints.slice(0, 2), NOW, 300) === null);
    check("twap null when span < window/2", (0, index_1.computeTwap)(feed([[NOW - 30, 59], [NOW - 20, 59], [NOW - 10, 59]]).prints, NOW, 300) === null);
    const t = (0, index_1.computeTwap)(freshFeed.prints, NOW, 300);
    check("twap computed on fresh feed", t !== null && Math.abs(t - 59.11) < 0.05, `${t?.toFixed(4)}`);
}
// oracle lag band (client-side)
{
    const spiky = feed([[NOW - 280, 59.0], [NOW - 200, 59.0], [NOW - 120, 59.0], [NOW - 40, 59.0], [NOW - 5, 65.0]]);
    const r = (0, index_1.evaluateTrade)(market(), spiky, noStats, "YES", 1000000n, NOW, 200);
    check("spot/TWAP lag over band refused (client-side)", !r.allowed && r.reasons.some((x) => x.code === "OracleLagExceeded" && !x.onChain), `lag ${r.lagBps?.toFixed(0)}bps`);
}
// stale feed flagged
{
    const stale = feed([[NOW - 900, 59.0], [NOW - 800, 59.0], [NOW - 700, 59.0]]);
    const r = (0, index_1.evaluateTrade)(market(), stale, noStats, "YES", 1000000n, NOW);
    check("stale feed flagged", r.reasons.some((x) => x.code === "StaleFeed" || x.code === "InsufficientPriceHistory"));
}
// manipulation cost: 5% lift at +40% spike needs 12.5% weight = 37.5s of 300s window
{
    const c = (0, index_1.estimateManipulationCost)(market(), 5);
    check("manipulation cost: 5% lift needs 12.5% spike weight", Math.abs(c.requiredSpikeWeightPct - 12.5) < 0.01, `${c.requiredSpikeWeightPct}%`);
    check("manipulation cost: sustained seconds = 38 (ceil 37.5)", c.sustainedSeconds === 38, `${c.sustainedSeconds}s`);
    check("manipulation cost: prints at 20s cadence = 2", c.printsNeeded === 2);
    check("manipulation cost: fees = prints * 5000", c.txFeesLamports === 10000n);
    check("manipulation cost: attacker position capped by maxBet here", c.maxBettableLamports === 20000000n, `${c.maxBettableLamports}`);
    const c20 = (0, index_1.estimateManipulationCost)(market(), 20);
    check("manipulation cost scales with target", c20.sustainedSeconds > c.sustainedSeconds && c20.printsNeeded > c.printsNeeded);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
