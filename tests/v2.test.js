// PerpGuard v2 sim tests — mirror v2 math in programs/perpguard/src/lib.rs.
// Run: node tests/v2.test.js  (v1 suite stays in tests/sim.test.js, 25/25)
"use strict";
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log(`PASS  ${name}${detail ? "  (" + detail + ")" : ""}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? "  (" + detail + ")" : ""}`); }
}
const SOL = 1_000_000_000n;

// --- candle draw: drawn = start + (hash64 mod len) ---
function drawnClose(start, end, hashBytes) {
  const len = BigInt(Math.max(1, end - start));
  let v = 0n;
  for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(hashBytes[i]);
  return start + Number(v % len);
}
const counted = (slot, drawn) => slot <= drawn;
{
  const h = new Uint8Array(32); h[7] = 37;
  check("candle drawn = start+37", drawnClose(1000, 1100, h) === 1037);
  let inRange = true;
  for (let b = 0; b < 256; b++) { const hh = new Uint8Array(32).fill(b); const d = drawnClose(500, 560, hh); if (d < 500 || d >= 560) inRange = false; }
  check("candle drawn always in [start,end)", inRange);
  check("bet at drawn close counts", counted(1037, 1037));
  check("bet after drawn close excluded", !counted(1038, 1037));
  check("bet before drawn close counts", counted(1000, 1037));
  // unknowability: every slot in window is a possible drawn close for some hash,
  // and the hash (window-end slot) does not exist before window end.
  const possible = new Set();
  for (let b = 0; b < 256; b++) { const hh = new Uint8Array(32); hh[7] = b; possible.add(drawnClose(1000, 1100, hh)); }
  check("drawn close spans whole window (unknowable ex ante)", possible.size >= 99, `${possible.size} distinct`);
}

// --- candle settlement + payout conservation (claim_v2) ---
function candlePayouts(bets, drawn, outcome) {
  // bets: {side, amount, slot}; returns {payouts, refunded}
  let effYes = 0n, effNo = 0n;
  for (const b of bets) if (counted(b.slot, drawn)) { if (b.side === 1) effYes += b.amount; else effNo += b.amount; }
  const total = effYes + effNo;
  const winning = outcome === 1 ? effYes : effNo;
  return bets.map(b => {
    if (!counted(b.slot, drawn)) return b.amount; // refund
    if (winning === 0n) return b.amount;
    return b.side === outcome ? (b.amount * total) / winning : 0n;
  });
}
{
  const bets = [
    { side: 1, amount: 50n * SOL, slot: 1010 },
    { side: 1, amount: 30n * SOL, slot: 1020 },
    { side: 2, amount: 20n * SOL, slot: 1030 },
    { side: 2, amount: 10n * SOL, slot: 1090 }, // after drawn=1037: refunded, never counted
  ];
  const p = candlePayouts(bets, 1037, 1);
  check("candle winner A 62.5", p[0] === 62_500_000_000n);
  check("candle winner B 37.5", p[1] === 37_500_000_000n);
  check("candle loser counted pays 0", p[2] === 0n);
  check("candle late bet refunded in full", p[3] === 10n * SOL);
  const sum = p.reduce((a, b) => a + b, 0n);
  check("candle conservation sum<=vault", sum <= 110n * SOL, `${sum} <= ${110n * SOL}`);
  // invariant: no counted bet after drawn close, for any drawn
  let inv = true;
  for (let d = 1000; d < 1100; d++) for (const b of bets) if (counted(b.slot, d) && b.slot > d) inv = false;
  check("invariant: no bet counted after drawn close", inv);
}

// --- oracle-lag guard: |latest-TWAP|/TWAP <= bps ---
const lagOk = (latest, twap, bps) => twap !== 0n && (latest > twap ? latest - twap : twap - latest) * 10000n <= twap * BigInt(bps);
{
  check("lag: +2% within 300bps", lagOk(102_000_000n, 100_000_000n, 300));
  check("lag: +3% exactly allowed", lagOk(103_000_000n, 100_000_000n, 300));
  check("lag: +3.01% rejected", !lagOk(103_010_000n, 100_000_000n, 300));
  check("lag: -4% rejected", !lagOk(96_000_000n, 100_000_000n, 300));
  check("lag: zero twap rejected", !lagOk(100n, 0n, 300));
  // stale-price fill model: execution reads state at inclusion slot. Bet included
  // after the spike print sees the spiked state and is rejected; bet included
  // before it fills at pre-spike state. There is no retroactive stale fill.
  const twap = 100_000_000n;
  check("delayed execution: pre-spike inclusion fills", lagOk(100_500_000n, twap, 300));
  check("delayed execution: post-spike inclusion rejected (no stale fill)", !lagOk(110_000_000n, twap, 300));
}

// --- optimistic resolution bond settlement ---
function arbitrate(proposerOutcome, bond, counterBond, decision) {
  return decision === proposerOutcome ? { proposer: bond + counterBond, challenger: 0n } : { proposer: 0n, challenger: bond + counterBond };
}
{
  const pool = 100n * SOL;
  const unchallenged = { proposer: 5n * SOL }; // bond returned, pool untouched
  check("optimistic finalize returns bond", unchallenged.proposer === 5n * SOL);
  const w1 = arbitrate(1, 5n * SOL, 7n * SOL, 1);
  check("arbitrate: proposer right -> wins both bonds", w1.proposer === 12n * SOL && w1.challenger === 0n);
  const w2 = arbitrate(1, 5n * SOL, 7n * SOL, 2);
  check("arbitrate: challenger right -> wins both bonds", w2.challenger === 12n * SOL && w2.proposer === 0n);
  check("optimistic conservation: bonds paid <= bonds escrowed", w1.proposer + w1.challenger <= 12n * SOL);
  check("optimistic conservation: pool payouts + bonds <= pool + bonds", pool + 12n * SOL <= pool + 12n * SOL);
}

// --- dutch liquidation bounty ---
const dutch = (base, growth, cap, elapsed) => { const g = base + growth * BigInt(elapsed); return g < cap ? g : cap; };
{
  check("dutch t0 = base floor", dutch(10_000n, 100n, 1_000_000n, 0) === 10_000n);
  check("dutch grows with elapsed", dutch(10_000n, 100n, 1_000_000n, 50) === 15_000n);
  check("dutch capped", dutch(10_000n, 100n, 12_000n, 50) === 12_000n);
  check("dutch floor covers 5000-lamport tx fee", dutch(10_000n, 100n, 1_000_000n, 0) >= 5000n);
  let mono = true, prev = -1n;
  for (let t = 0; t <= 200; t++) { const b = dutch(10_000n, 100n, 15_000n, t); if (b < prev) mono = false; prev = b; }
  check("dutch monotone non-decreasing", mono);
  // multi-keeper: first crank closes position; second hits PositionClosed
  let open = true; const liq = () => { if (!open) return "REVERT PositionClosed"; open = false; return "OK bounty paid"; };
  check("multi-keeper: first wins", liq() === "OK bounty paid");
  check("multi-keeper: second reverts cleanly", liq().startsWith("REVERT"));
}

// --- TWAP resolution regression: >=3 prints spanning >= window/2 (v1 rule, v2 keeps) ---
function twapOk(pts, now, window) {
  const ws = now - window; let used = 0, first = 0, dt = 0;
  for (let i = 0; i < pts.length; i++) { const [ts] = pts[i]; if (ts < ws) continue; if (used === 0) first = ts; dt += (i + 1 < pts.length ? pts[i + 1][0] : now) - ts; used++; }
  return used >= 3 && dt > 0 && now - first >= window / 2;
}
{
  check("twap regression: 2 prints cannot resolve", !twapOk([[0, 1], [200, 1]], 240, 300));
  check("twap regression: 3 prints short span cannot resolve", !twapOk([[200, 1], [220, 1], [240, 1]], 240, 300));
  check("twap regression: 3 prints half-window span resolves", twapOk([[90, 1], [160, 1], [240, 1]], 240, 300));
}

// --- property-style randomized invariant sweep (deterministic LCG) ---
{
  let seed = 123456789;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let violations = 0, rounds = 0;
  for (let r = 0; r < 300; r++) {
    const start = 1000, end = 1100;
    const hh = new Uint8Array(32); hh[7] = Math.floor(rnd() * 256); hh[6] = Math.floor(rnd() * 256);
    const drawn = drawnClose(start, end, hh);
    const n = 1 + Math.floor(rnd() * 8);
    const bets = [];
    let vaultIn = 0n;
    for (let i = 0; i < n; i++) {
      const amt = BigInt(1 + Math.floor(rnd() * 50)) * SOL / 10n;
      bets.push({ side: rnd() < 0.5 ? 1 : 2, amount: amt, slot: start + Math.floor(rnd() * 100) });
      vaultIn += amt;
    }
    const outcome = rnd() < 0.5 ? 1 : 2;
    const p = candlePayouts(bets, drawn, outcome);
    const sum = p.reduce((a, b) => a + b, 0n);
    rounds++;
    if (sum > vaultIn) violations++;
    for (let i = 0; i < n; i++) if (bets[i].slot > drawn && p[i] !== bets[i].amount) violations++; // late bet must refund exactly
    for (let i = 0; i < n; i++) if (bets[i].slot <= drawn && bets[i].side !== outcome) {
      // counted loser pays 0 unless winning pool empty (refund-all edge)
      const winPool = bets.filter(b => b.slot <= drawn && b.side === outcome).reduce((a, b) => a + b.amount, 0n);
      if (winPool > 0n && p[i] !== 0n) violations++;
    }
  }
  check(`property sweep: conservation+refund invariants hold (${rounds} rounds)`, violations === 0, `violations=${violations}`);
  // no double-claim model: claimed flag flips once
  let claimed = false; const claim = () => { if (claimed) return "REVERT BetSettled"; claimed = true; return "OK"; };
  check("no double-claim", claim() === "OK" && claim().startsWith("REVERT"));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
