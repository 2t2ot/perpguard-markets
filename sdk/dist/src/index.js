"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerpGuardClient = exports.SIDE_NO = exports.SIDE_YES = exports.PRICE_SCALE = exports.FEED_MAX_STALE_SECS = exports.MAX_SIDE_SHARE_BPS = exports.DEFAULT_RPC = exports.PERPGUARD_PROGRAM_ID = void 0;
exports.computeTwap = computeTwap;
exports.evaluateTrade = evaluateTrade;
exports.estimateManipulationCost = estimateManipulationCost;
exports.decodeMarket = decodeMarket;
exports.decodeFeed = decodeFeed;
/**
 * @perpguard/sdk — Guard-as-a-Service client for PerpGuard Markets (devnet).
 *
 * What this is today (honest scope): a typed, read-only client that mirrors
 * the PerpGuard program's guard math client-side so integrators can
 * pre-flight a trade before signing, plus transaction builders for the
 * permissionless TWAP resolution crank. Every check below is re-enforced
 * on-chain by the program (`programs/perpguard/src/lib.rs`); the SDK never
 * replaces that enforcement, it predicts it — a trade the SDK rejects would
 * revert on-chain, and a trade the SDK allows can still revert if chain
 * state moves between the check and the send.
 *
 * Roadmap (not in this version): a true CPI `check_trade()` instruction so
 * other programs can enforce PerpGuard guards atomically inside their own
 * transactions. That requires a program-v2 instruction; until it lands,
 * Guard-as-a-Service is client-side pre-trade checks + tx builders.
 *
 * Program (devnet): t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t
 */
const web3_js_1 = require("@solana/web3.js");
const crypto_1 = require("crypto");
exports.PERPGUARD_PROGRAM_ID = new web3_js_1.PublicKey("t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t");
exports.DEFAULT_RPC = "https://api.devnet.solana.com";
/** Mirrors lib.rs constants. */
exports.MAX_SIDE_SHARE_BPS = 3000; // 30% of a side pool
exports.FEED_MAX_STALE_SECS = 180;
exports.PRICE_SCALE = 1_000_000;
exports.SIDE_YES = 1;
exports.SIDE_NO = 2;
function disc(name) {
    return (0, crypto_1.createHash)("sha256").update(`global:${name}`).digest().subarray(0, 8);
}
function toPk(x) {
    return typeof x === "string" ? new web3_js_1.PublicKey(x) : x;
}
/** Mirror of on-chain compute_twap: >=3 in-window prints spanning >= window/2. */
function computeTwap(prints, nowSecs, windowSecs) {
    const ws = nowSecs - windowSecs;
    const inWin = prints.filter((p) => p.ts >= ws);
    if (inWin.length < 3)
        return null;
    if (nowSecs - inWin[0].ts < windowSecs / 2)
        return null;
    let wsum = 0;
    let dtSum = 0;
    for (let i = 0; i < inWin.length; i++) {
        const next = i + 1 < inWin.length ? inWin[i + 1].ts : nowSecs;
        const dt = Math.max(0, next - inWin[i].ts);
        wsum += inWin[i].price * dt;
        dtSum += dt;
    }
    return dtSum > 0 ? wsum / dtSum : null;
}
/**
 * Pure guard evaluation over already-fetched state. This is the exact
 * mirror of `place_bet`'s checks in lib.rs (same order, same integer
 * arithmetic for the 30% cap), plus the client-side oracle-lag band.
 * Exported so integrators (and tests) can run it without RPC.
 */
function evaluateTrade(market, feed, stats, side, amountLamports, nowSecs, maxLagBps = 200) {
    const reasons = [];
    const add = (code, detail, onChain) => reasons.push({ code, detail, onChain });
    if (market.kind !== 0)
        add("WrongKind", "market is not a prediction market", true);
    if (market.state !== 0 || market.paused)
        add("MarketNotOpen", market.paused ? "market is paused" : "market already resolved", true);
    if (nowSecs >= market.closeTime)
        add("BettingClosed", `now ${nowSecs} >= close_time ${market.closeTime}`, true);
    if (amountLamports <= 0n || amountLamports > market.maxBetLamports)
        add("InvalidAmount", `amount ${amountLamports} outside (0, max_bet ${market.maxBetLamports}]`, true);
    const walletSide = side === "YES" ? stats.yesTotalLamports : stats.noTotalLamports;
    const sidePool = side === "YES" ? market.yesPoolLamports : market.noPoolLamports;
    const walletAfter = walletSide + amountLamports;
    const poolAfter = sidePool + amountLamports;
    const capApplies = poolAfter > market.maxBetLamports * 4n;
    if (capApplies && walletAfter * 10000n > poolAfter * BigInt(exports.MAX_SIDE_SHARE_BPS))
        add("PositionCapExceeded", `wallet would hold ${walletAfter}/${poolAfter} of the ${side} pool (>30%)`, true);
    // Headroom before the binding cap (absolute max bet, and the 30% rule once
    // the pool is deep: walletAfter <= 0.3 * poolAfter  =>  x <= (0.3*pool - wallet)/0.7).
    let maxAdditional = market.maxBetLamports;
    if (sidePool + maxAdditional > market.maxBetLamports * 4n) {
        // solve (wallet + x) * 10000 <= (pool + x) * 3000  =>  x * 7000 <= pool*3000 - wallet*10000
        const num = sidePool * 3000n - walletSide * 10000n;
        const capHeadroom = num > 0n ? num / 7000n : 0n;
        if (capHeadroom < maxAdditional)
            maxAdditional = capHeadroom;
    }
    const twap = computeTwap(feed.prints, nowSecs, market.twapWindowSecs);
    const last = feed.prints.length ? feed.prints[feed.prints.length - 1] : null;
    const spot = last ? last.price : null;
    const feedAgeSecs = last ? nowSecs - last.ts : null;
    let lagBps = null;
    if (twap !== null && spot !== null && twap > 0)
        lagBps = (Math.abs(spot - twap) / twap) * 10000;
    if (twap === null)
        add("InsufficientPriceHistory", "feed cannot produce a TWAP yet (>=3 prints spanning >= window/2 required)", false);
    if (feedAgeSecs !== null && feedAgeSecs > exports.FEED_MAX_STALE_SECS)
        add("StaleFeed", `newest print is ${feedAgeSecs}s old (> ${exports.FEED_MAX_STALE_SECS}s)`, false);
    if (lagBps !== null && lagBps > maxLagBps)
        add("OracleLagExceeded", `spot/TWAP lag ${lagBps.toFixed(1)}bps exceeds band ${maxLagBps}bps`, false);
    return {
        allowed: reasons.length === 0,
        reasons,
        caps: {
            maxBetLamports: market.maxBetLamports,
            sideShareCapBps: exports.MAX_SIDE_SHARE_BPS,
            capApplies,
            walletSideAfterLamports: walletAfter,
            poolAfterLamports: poolAfter,
            shareAfterBps: poolAfter > 0n ? Number((walletAfter * 10000n) / poolAfter) : 0,
            maxAdditionalLamports: maxAdditional,
        },
        lagBps,
        twap,
        spot,
        feedAgeSecs,
        secondsToClose: market.closeTime - nowSecs,
        market,
    };
}
/**
 * Manipulation-cost model (documented estimate, not a guarantee):
 * under plain TWAP, lifting settlement by `pct`% with spike prints at +40%
 * requires the spike to hold weight w = pct/40 of the window's total
 * time-weight. Sustained seconds = w * window span; prints at the keeper's
 * 20s cadence; each push_price costs the 5,000-lamport base fee and can
 * only be sent by the feed authority — so this prices an authority-
 * compromise / sustained oracle-manipulation scenario, not a retail attack.
 * The attacker's extractable profit is separately capped by the bet caps:
 * maxBettable is the largest position the 30% rule + absolute cap allow.
 */
function estimateManipulationCost(market, targetPct, spikePct = 40) {
    const w = Math.min(targetPct / spikePct, 1);
    const sustainedSeconds = Math.ceil(w * market.twapWindowSecs);
    const printsNeeded = Math.max(1, Math.ceil(sustainedSeconds / 20));
    const pool = market.yesPoolLamports + market.noPoolLamports;
    // Largest single-wallet position on the deeper side under the caps.
    const deeper = market.yesPoolLamports > market.noPoolLamports
        ? market.yesPoolLamports
        : market.noPoolLamports;
    let maxBettable = market.maxBetLamports;
    if (deeper + maxBettable > market.maxBetLamports * 4n) {
        const num = deeper * 3000n; // fresh wallet: x*7000 <= pool*3000
        const head = num / 7000n;
        if (head < maxBettable)
            maxBettable = head;
    }
    return {
        targetPct,
        requiredSpikeWeightPct: w * 100,
        sustainedSeconds,
        printsNeeded,
        txFeesLamports: BigInt(printsNeeded) * 5000n,
        maxBettableLamports: maxBettable,
        poolAtRiskLamports: pool,
        robustVariantNote: "Under the keeper's trimmed TWAP a lone spike print is trimmed out entirely; " +
            "under the weighted median the attacker must hold >50% of window weight. " +
            "Both raise the sustained-seconds requirement by an order of magnitude vs plain TWAP.",
        model: `plain-TWAP weight model: lift ≈ spikePct × (spike seconds / window ${market.twapWindowSecs}s); ` +
            `spike +${spikePct}%, 20s print cadence, 5,000 lamports/push_price (feed authority only)`,
    };
}
class PerpGuardClient {
    connection;
    programId;
    constructor(opts) {
        this.connection = new web3_js_1.Connection(opts?.rpcUrl ?? exports.DEFAULT_RPC, "confirmed");
        this.programId = opts?.programId ? toPk(opts.programId) : exports.PERPGUARD_PROGRAM_ID;
    }
    statsPda(market, wallet) {
        return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from("stats"), market.toBuffer(), wallet.toBuffer()], this.programId)[0];
    }
    async getMarket(market) {
        const pk = toPk(market);
        const info = await this.connection.getAccountInfo(pk);
        if (!info)
            throw new Error(`market account not found: ${pk.toBase58()}`);
        return decodeMarket(pk, info.data);
    }
    async getFeed(feed) {
        const pk = toPk(feed);
        const info = await this.connection.getAccountInfo(pk);
        if (!info)
            throw new Error(`feed account not found: ${pk.toBase58()}`);
        return decodeFeed(pk, info.data);
    }
    async getWalletStats(market, wallet) {
        const pda = this.statsPda(toPk(market), toPk(wallet));
        const info = await this.connection.getAccountInfo(pda);
        if (!info)
            return { exists: false, yesTotalLamports: 0n, noTotalLamports: 0n };
        const d = info.data;
        return {
            exists: true,
            yesTotalLamports: d.readBigUInt64LE(72),
            noTotalLamports: d.readBigUInt64LE(80),
        };
    }
    /** Pre-trade guard check mirroring place_bet. Read-only. */
    async checkTrade(params) {
        const market = await this.getMarket(params.market);
        const [feed, stats] = await Promise.all([
            this.getFeed(market.feed),
            this.getWalletStats(market.address, params.wallet),
        ]);
        return evaluateTrade(market, feed, stats, params.side, BigInt(params.amountLamports), params.nowSecs ?? Math.floor(Date.now() / 1000), params.maxLagBps ?? 200);
    }
    /**
     * Build the permissionless resolve_market transaction (oracle mode: the
     * on-chain TWAP decides; any crank wallet may sign). Returns the unsigned
     * transaction plus the locally computed TWAP/readiness so the caller can
     * decide whether to send. Simulation is the caller's choice — see the
     * example for a simulate-before-send flow.
     */
    async resolveWithTwap(market, crank) {
        const m = await this.getMarket(market);
        const feed = await this.getFeed(m.feed);
        const now = Math.floor(Date.now() / 1000);
        const twap = computeTwap(feed.prints, now, m.twapWindowSecs);
        const ready = twap !== null && now >= m.closeTime && m.state === 0;
        const data = Buffer.concat([disc("resolve_market"), Buffer.from([1])]);
        const ix = new web3_js_1.TransactionInstruction({
            programId: this.programId,
            keys: [
                { pubkey: toPk(crank), isSigner: true, isWritable: true },
                { pubkey: m.address, isSigner: false, isWritable: true },
                { pubkey: m.feed, isSigner: false, isWritable: false },
            ],
            data,
        });
        const tx = new web3_js_1.Transaction().add(ix);
        tx.feePayer = toPk(crank);
        const reason = ready
            ? `TWAP $${twap.toFixed(4)} ready; outcome would be ${(twap >= m.thresholdPrice) === m.thresholdIsAbove ? "YES" : "NO"} vs strike $${m.thresholdPrice.toFixed(2)}`
            : m.state !== 0
                ? "market already resolved"
                : now < m.closeTime
                    ? `market closes in ${m.closeTime - now}s`
                    : "TWAP not ready (needs >=3 prints spanning >= window/2)";
        return { transaction: tx, instruction: ix, market: m, twap, ready, reason };
    }
    async getManipulationCost(market, pct) {
        const m = await this.getMarket(market);
        return estimateManipulationCost(m, pct);
    }
}
exports.PerpGuardClient = PerpGuardClient;
// --- account decoding (layouts mirror lib.rs; verified against the keeper's
// --- decode_market/decode_feed, which ran against devnet on Dec 8) ---
function decodeMarket(address, data) {
    let o = 8; // Anchor discriminator
    const authority = new web3_js_1.PublicKey(data.subarray(o, o + 32));
    o += 32;
    const marketId = data.readBigUInt64LE(o);
    o += 8;
    const kind = data[o];
    const resolveMode = data[o + 1];
    o += 2;
    const qlen = data.readUInt32LE(o);
    o += 4;
    const question = data.subarray(o, o + qlen).toString("utf8");
    o += qlen;
    const feed = new web3_js_1.PublicKey(data.subarray(o, o + 32));
    o += 32;
    const closeTime = Number(data.readBigInt64LE(o));
    o += 8;
    const maxBetLamports = data.readBigUInt64LE(o);
    o += 8;
    const twapWindowSecs = Number(data.readBigInt64LE(o));
    o += 8;
    const thresholdPrice = Number(data.readBigUInt64LE(o)) / exports.PRICE_SCALE;
    o += 8;
    const thresholdIsAbove = data[o] !== 0;
    const state = data[o + 1];
    const paused = data[o + 2] !== 0;
    const outcome = data[o + 3];
    o += 4;
    const yesPoolLamports = data.readBigUInt64LE(o);
    o += 8;
    const noPoolLamports = data.readBigUInt64LE(o);
    o += 8;
    const openNotionalLamports = data.readBigUInt64LE(o);
    o += 8;
    const totalBets = data.readBigUInt64LE(o);
    o += 8;
    const resolvedTwap = Number(data.readBigUInt64LE(o)) / exports.PRICE_SCALE;
    return {
        address, authority, marketId, kind, resolveMode, question, feed,
        closeTime, maxBetLamports, twapWindowSecs, thresholdPrice,
        thresholdIsAbove, state, paused, outcome, yesPoolLamports,
        noPoolLamports, openNotionalLamports, totalBets, resolvedTwap,
    };
}
function decodeFeed(address, data) {
    let o = 8 + 32; // discriminator + authority
    const feedId = data.readBigUInt64LE(o);
    o += 8;
    const head = data[o];
    const count = data[o + 1];
    o += 2;
    const prices = [];
    for (let i = 0; i < 16; i++) {
        prices.push(data.readBigUInt64LE(o));
        o += 8;
    }
    const tss = [];
    for (let i = 0; i < 16; i++) {
        tss.push(Number(data.readBigInt64LE(o)));
        o += 8;
    }
    const prints = [];
    const start = (head + 16 - count) % 16;
    for (let i = 0; i < count; i++) {
        const idx = (start + i) % 16;
        prints.push({ ts: tss[idx], price: Number(prices[idx]) / exports.PRICE_SCALE });
    }
    return { address, feedId, prints };
}
