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
import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
export declare const PERPGUARD_PROGRAM_ID: PublicKey;
export declare const DEFAULT_RPC = "https://api.devnet.solana.com";
/** Mirrors lib.rs constants. */
export declare const MAX_SIDE_SHARE_BPS = 3000;
export declare const FEED_MAX_STALE_SECS = 180;
export declare const PRICE_SCALE = 1000000;
export declare const SIDE_YES = 1;
export declare const SIDE_NO = 2;
export type Side = "YES" | "NO";
export interface MarketState {
    address: PublicKey;
    authority: PublicKey;
    marketId: bigint;
    kind: number;
    resolveMode: number;
    question: string;
    feed: PublicKey;
    closeTime: number;
    maxBetLamports: bigint;
    twapWindowSecs: number;
    thresholdPrice: number;
    thresholdIsAbove: boolean;
    state: number;
    paused: boolean;
    outcome: number;
    yesPoolLamports: bigint;
    noPoolLamports: bigint;
    openNotionalLamports: bigint;
    totalBets: bigint;
    resolvedTwap: number;
}
export interface FeedPrint {
    ts: number;
    price: number;
}
export interface FeedState {
    address: PublicKey;
    feedId: bigint;
    prints: FeedPrint[];
}
export interface WalletStats {
    exists: boolean;
    yesTotalLamports: bigint;
    noTotalLamports: bigint;
}
export interface GuardReason {
    code: string;
    detail: string;
    onChain: boolean;
}
export interface CheckTradeParams {
    market: PublicKey | string;
    side: Side;
    amountLamports: bigint | number;
    wallet: PublicKey | string;
    /** Client-side oracle-lag band: reject when |spot - TWAP| exceeds this.
     * The program enforces staleness (<180s) for perps and TWAP sufficiency
     * for resolution; the lag band is an additional integrator-side guard. */
    maxLagBps?: number;
    nowSecs?: number;
}
export interface CheckTradeResult {
    allowed: boolean;
    reasons: GuardReason[];
    caps: {
        maxBetLamports: bigint;
        sideShareCapBps: number;
        capApplies: boolean;
        walletSideAfterLamports: bigint;
        poolAfterLamports: bigint;
        shareAfterBps: number;
        maxAdditionalLamports: bigint;
    };
    lagBps: number | null;
    twap: number | null;
    spot: number | null;
    feedAgeSecs: number | null;
    secondsToClose: number;
    market: MarketState;
}
export interface ResolveResult {
    transaction: Transaction;
    instruction: TransactionInstruction;
    market: MarketState;
    twap: number | null;
    ready: boolean;
    reason: string;
}
export interface ManipulationCost {
    targetPct: number;
    /** Fraction of the TWAP window's time-weight a +40% spike must hold. */
    requiredSpikeWeightPct: number;
    sustainedSeconds: number;
    printsNeeded: number;
    txFeesLamports: bigint;
    maxBettableLamports: bigint;
    poolAtRiskLamports: bigint;
    robustVariantNote: string;
    model: string;
}
/** Mirror of on-chain compute_twap: >=3 in-window prints spanning >= window/2. */
export declare function computeTwap(prints: FeedPrint[], nowSecs: number, windowSecs: number): number | null;
/**
 * Pure guard evaluation over already-fetched state. This is the exact
 * mirror of `place_bet`'s checks in lib.rs (same order, same integer
 * arithmetic for the 30% cap), plus the client-side oracle-lag band.
 * Exported so integrators (and tests) can run it without RPC.
 */
export declare function evaluateTrade(market: MarketState, feed: FeedState, stats: WalletStats, side: Side, amountLamports: bigint, nowSecs: number, maxLagBps?: number): CheckTradeResult;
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
export declare function estimateManipulationCost(market: MarketState, targetPct: number, spikePct?: number): ManipulationCost;
export declare class PerpGuardClient {
    readonly connection: Connection;
    readonly programId: PublicKey;
    constructor(opts?: {
        rpcUrl?: string;
        programId?: PublicKey | string;
    });
    statsPda(market: PublicKey, wallet: PublicKey): PublicKey;
    getMarket(market: PublicKey | string): Promise<MarketState>;
    getFeed(feed: PublicKey | string): Promise<FeedState>;
    getWalletStats(market: PublicKey | string, wallet: PublicKey | string): Promise<WalletStats>;
    /** Pre-trade guard check mirroring place_bet. Read-only. */
    checkTrade(params: CheckTradeParams): Promise<CheckTradeResult>;
    /**
     * Build the permissionless resolve_market transaction (oracle mode: the
     * on-chain TWAP decides; any crank wallet may sign). Returns the unsigned
     * transaction plus the locally computed TWAP/readiness so the caller can
     * decide whether to send. Simulation is the caller's choice — see the
     * example for a simulate-before-send flow.
     */
    resolveWithTwap(market: PublicKey | string, crank: PublicKey | string): Promise<ResolveResult>;
    getManipulationCost(market: PublicKey | string, pct: number): Promise<ManipulationCost>;
}
export declare function decodeMarket(address: PublicKey, data: Buffer): MarketState;
export declare function decodeFeed(address: PublicKey, data: Buffer): FeedState;
