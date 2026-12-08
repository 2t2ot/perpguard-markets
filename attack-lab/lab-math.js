// PerpGuard Attack Lab math — mirrors on-chain compute_twap (programs/perpguard/src/lib.rs)
// and the place_bet caps (MAX_SIDE_SHARE_BPS=3000, active when pool_after > 4*max_bet).
// Pure functions: runs in the demo page and in the node harness. No transactions, read-only.
(function (root) {
  "use strict";
  function twapFromPrints(prints, now, windowSecs) {
    // prints: [[ts, priceUsd], ...] oldest->newest. Weight = time until next print (or now),
    // exactly like compute_twap: prints older than now-window are skipped.
    let w = 0, dt = 0, used = 0, first = 0;
    for (let i = 0; i < prints.length; i++) {
      const ts = prints[i][0], price = prints[i][1];
      if (ts < now - windowSecs) continue;
      const next = i + 1 < prints.length ? prints[i + 1][0] : now;
      const d = Math.max(0, next - ts);
      if (!used) first = ts;
      w += price * d; dt += d; used++;
    }
    const span = used ? now - first : 0;
    const ok = used >= 3 && dt > 0 && span >= windowSecs / 2;
    return { twap: dt > 0 ? w / dt : null, used: used, span: span, ok: ok, totalWeight: dt };
  }
  function outcomeOf(twap, strike, above) {
    if (twap === null || !(strike > 0)) return null;
    return above ? (twap >= strike ? "YES" : "NO") : (twap < strike ? "YES" : "NO");
  }
  // Build a print series over [0, window]: fair prints every cadence, then a spike segment
  // of spikeSecs at the end (spike prints every cadence, first one exactly at window-spikeSecs).
  function buildScenario(o) {
    const W = o.window, c = Math.max(1, o.cadence), D = Math.min(Math.max(0, o.spikeSecs), W);
    const spikePrice = o.fair * (1 + o.spikePct / 100);
    const prints = [];
    const spikeStart = W - D;
    for (let t = 0; t < spikeStart; t += c) prints.push([t, o.fair]);
    if (D > 0) { for (let t = spikeStart; t < W; t += c) prints.push([t, spikePrice]); }
    else if (!prints.length || prints[prints.length - 1][0] < W) prints.push([Math.max(0, W - c), o.fair]);
    const withSpike = twapFromPrints(prints, W, W);
    const fairPrints = []; for (let t = 0; t < W; t += c) fairPrints.push([t, o.fair]);
    const without = twapFromPrints(fairPrints, W, W);
    const spikePrints = D > 0 ? Math.ceil(D / c) : 0;
    return { prints: prints, spikePrice: spikePrice, spikePrints: spikePrints,
      twapWith: withSpike.twap, twapWithout: without.twap, okWith: withSpike.ok, usedWith: withSpike.used,
      liftPct: (withSpike.twap && o.fair > 0) ? (withSpike.twap / o.fair - 1) * 100 : null,
      outcomeWith: outcomeOf(withSpike.twap, o.strike, o.above),
      outcomeWithout: outcomeOf(without.twap, o.strike, o.above),
      singlePrintOutcome: outcomeOf(spikePrice, o.strike, o.above) };
  }
  // Manipulation cost: TWAP lift from a sustained spike = spikePct * (spikeSecs / window)
  // (time-weighting). Invert: seconds & prints needed for a target lift.
  function manipulationCost(o) {
    const s = Math.abs(o.spikePct), t = Math.abs(o.targetPct);
    if (!(s > 0) || !(o.window > 0)) return { secs: null, prints: null, feasible: false };
    const secs = o.window * t / s;
    const prints = secs > 0 ? Math.max(1, Math.ceil(secs / Math.max(1, o.cadence))) : 0;
    return { secs: secs, prints: prints, feasible: secs <= o.window };
  }
  function flipCost(o) {
    // Signed TWAP move (%) needed to reach the strike from fair.
    if (!(o.fair > 0) || !(o.strike > 0)) return { neededPct: null, secs: null, prints: null, feasible: false, direction: null };
    const needed = (o.strike / o.fair - 1) * 100; // + means TWAP must rise to strike
    const upHelps = o.above ? needed > 0 : needed < 0; // up-spike moves toward YES only for "above" markets below strike
    const already = o.above ? o.fair >= o.strike : o.fair < o.strike;
    if (already) return { neededPct: needed, secs: 0, prints: 0, feasible: true, direction: "already" };
    if (!upHelps) return { neededPct: needed, secs: null, prints: null, feasible: false, direction: "down-spike-needed" };
    const mc = manipulationCost({ window: o.window, cadence: o.cadence, spikePct: o.spikePct, targetPct: Math.abs(needed) });
    return { neededPct: needed, secs: mc.secs, prints: mc.prints, feasible: mc.feasible, direction: "up" };
  }
  // Whale cap: mirrors place_bet — bet <= maxBet; if pool_after > 4*maxBet then
  // (existing+bet)/(sidePool+bet) <= 30%.
  function whaleCap(o) {
    const side = Math.max(0, o.sidePool), maxBet = Math.max(0, o.maxBet), bet = Math.max(0, o.bet), ex = Math.max(0, o.existing || 0);
    const poolAfter = side + bet;
    const sharePct = poolAfter > 0 ? (ex + bet) / poolAfter * 100 : 0;
    const capActive = poolAfter > 4 * maxBet;
    let maxAllowed = maxBet;
    if (side + maxBet > 4 * maxBet) { // cap binds at max bet: solve (ex+B)/(side+B)<=0.30
      maxAllowed = Math.min(maxBet, Math.max(0, (0.30 * side - ex) / 0.70));
    }
    const blockedAbs = bet > maxBet;
    const blockedShare = capActive && sharePct > 30;
    const totalBefore = side + Math.max(0, o.otherPool);
    const impliedBefore = totalBefore > 0 ? side / totalBefore * 100 : 50;
    const totalAfter = totalBefore + bet;
    const impliedAfter = totalAfter > 0 ? (side + bet) / totalAfter * 100 : 50;
    return { sharePct: sharePct, capActive: capActive, maxAllowed: maxAllowed,
      blocked: blockedAbs || blockedShare, blockedAbs: blockedAbs, blockedShare: blockedShare,
      impliedBefore: impliedBefore, impliedAfter: impliedAfter,
      payoutMultiple: (side + bet) > 0 ? totalAfter / (side + bet) : null };
  }
  // Tonight's real v2 attack (guard-demo/evidence.json proofs.spike): 7 on-chain prints,
  // resolve cranked at close+2 (on-chain clock 1796746937) -> TWAP $60.957378.
  const V2_REPLAY = {
    fair: 58.99806423, strike: 70.8, above: true, window: 120, spikePct: 40, spikeSecs: 9, betSol: 0.05,
    prints: [[1796746834, 58.909174], [1796746854, 58.895844], [1796746874, 58.855048], [1796746893, 58.863756], [1796746909, 58.88889], [1796746922, 58.918717], [1796746928, 82.5973]],
    resolveTs: 1796746937, spikePrice: 82.5973, onchainTwap: 60.957378,
    market: "6oQt3ZR78g1xZF8pp8xbjesNAhfH844xzCdVsSKsZH3o",
    txs: { spike: "4c2Bs8UGGtTKbQys2puzckpkoCWhmwNgYyaLcZ4KoyZCWuTDcJ33Rn31VJcRQM9rJuUUJMt256jjzQBWbkmuUvHw",
      resolve: "3G6hjSVLJ2mdNnZwAJJCXHBEvKfbarkhrh1PHBtZzojcshV8s4xfFnZPnpevitovMAfpzoSA4xaR1SQ318cU3QrQ",
      claim: "2g8ZEHX9Z1aLXBFbcoSYM7rBgDTkFBS89dohJghwc1yYY87e7ZcT6VbjK2hWJ2hwyQeXw4zRNp6KZcU7KX7kLMiB" }
  };
  function replayV2() {
    const r = twapFromPrints(V2_REPLAY.prints, V2_REPLAY.resolveTs, V2_REPLAY.window);
    return { twap: r.twap, used: r.used, span: r.span, ok: r.ok,
      liftPct: (r.twap / V2_REPLAY.fair - 1) * 100,
      outcome: outcomeOf(r.twap, V2_REPLAY.strike, true),
      singlePrintOutcome: outcomeOf(V2_REPLAY.spikePrice, V2_REPLAY.strike, true) };
  }
  const api = { twapFromPrints: twapFromPrints, outcomeOf: outcomeOf, buildScenario: buildScenario,
    manipulationCost: manipulationCost, flipCost: flipCost, whaleCap: whaleCap, V2_REPLAY: V2_REPLAY, replayV2: replayV2 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LabMath = api;
})(typeof window !== "undefined" ? window : globalThis);
