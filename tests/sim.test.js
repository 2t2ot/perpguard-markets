// PerpGuard sim tests — mirror the on-chain math in programs/perpguard/src/lib.rs
// and assert the security invariants. No dependencies: `node tests/sim.test.js`.
"use strict";
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log(`PASS  ${name}${detail ? "  (" + detail + ")" : ""}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? "  (" + detail + ")" : ""}`); }
}
const SOL = 1_000_000_000n;

// --- parimutuel payout: payout = amount * total / winning_pool (lib.rs claim) ---
function payout(amount, total, winning) {
  if (winning === 0n) return amount; // refund-all edge
  return (amount * total) / winning;
}
{
  // YES pool 80 (A:50 B:30), NO pool 20 (C:20). Outcome YES.
  const total = 100n * SOL, win = 80n * SOL;
  const pa = payout(50n * SOL, total, win), pb = payout(30n * SOL, total, win);
  check("parimutuel A payout 62.5", pa === 62_500_000_000n, pa.toString());
  check("parimutuel B payout 37.5", pb === 37_500_000_000n, pb.toString());
  check("parimutuel conservation sum<=pool", pa + pb <= total, `${pa + pb} <= ${total}`);
  // rounding dust stays in vault, never overpays
  const dust = payout(1n, 100n, 3n) * 3n;
  check("rounding never overpays", dust <= 100n, `3x${payout(1n, 100n, 3n)}=${dust}`);
  check("empty winning side refunds", payout(7n * SOL, 7n * SOL, 0n) === 7n * SOL);
}

// --- per-wallet side-share cap (lib.rs place_bet): pool>4*maxBet => wallet<=30% ---
function capOk(walletAfter, poolAfter, maxBet) {
  if (poolAfter > maxBet * 4n) return walletAfter * 10000n <= poolAfter * 3000n;
  return true;
}
{
  const maxBet = 5n * SOL;
  check("cap: whale 40% blocked", !capOk(40n * SOL, 100n * SOL, maxBet));
  check("cap: 30% exactly allowed", capOk(30n * SOL, 100n * SOL, maxBet));
  check("cap: small pool uses absolute cap only", capOk(5n * SOL, 10n * SOL, maxBet));
  check("cap: first bet into empty pool allowed", capOk(5n * SOL, 5n * SOL, maxBet));
}

// --- TWAP (lib.rs compute_twap): >=3 prints, span>=window/2, time-weighted ---
function twap(pts, now, window) {
  const ws = now - window;
  let w = 0n, dt = 0n, used = 0, first = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ts, price] = pts[i];
    if (ts < ws) continue;
    const next = i + 1 < pts.length ? pts[i + 1][0] : now;
    const d = BigInt(Math.max(0, next - ts));
    if (used === 0) first = ts;
    w += BigInt(price) * d; dt += d; used++;
  }
  if (used < 3 || dt === 0n || now - first < window / 2) return null;
  return Number(w / dt);
}
{
  const P = 142_500_000; // $142.50 scaled 1e6
  const honest = [[0, P], [60, P], [120, P], [180, P]];
  check("twap honest = spot", twap(honest, 240, 300) === P);
  // attacker spikes last print to $200 for 5s before resolve at t=240
  const spiked = [[0, P], [60, P], [120, P], [180, P], [235, 200_000_000]];
  const t = twap(spiked, 240, 300);
  check("twap resists 5s spike", t !== null && t < P * 1.02, `twap=${(t / 1e6).toFixed(2)} vs spot 200`);
  check("twap needs >=3 prints", twap([[0, P], [100, P]], 240, 300) === null);
  check("twap needs span>=window/2", twap([[200, P], [220, P], [240, P]], 240, 300) === null);
  // threshold decision: SOL > $145? honest TWAP says NO even with spiked spot
  check("oracle decision immune to spike", (t >= 145_000_000) === false);
}

// --- perp-lite (lib.rs perp_payout / perp_loss / liquidate) ---
function perpLoss(margin, lev, entry, exit, dir) {
  const notional = margin * BigInt(lev);
  const adverse = dir === 1 ? (entry > exit ? entry - exit : 0n) : (exit > entry ? exit - entry : 0n);
  return (notional * adverse) / entry;
}
function perpPayout(margin, lev, entry, exit, dir) {
  const notional = margin * BigInt(lev);
  const fav = dir === 1 ? (exit > entry ? exit - entry : 0n) : (entry > exit ? entry - exit : 0n);
  const profit = (notional * fav) / entry;
  if (profit > 0n) return margin + profit;
  const loss = perpLoss(margin, lev, entry, exit, dir);
  return margin > loss ? margin - loss : 0n;
}
{
  const E = 100_000_000n, M = 10n * SOL;
  check("long +10% lev2 pays 12", perpPayout(M, 2, E, 110_000_000n, 1) === 12n * SOL);
  check("long -10% lev2 pays 8", perpPayout(M, 2, E, 90_000_000n, 1) === 8n * SOL);
  check("short +10% move pays 8", perpPayout(M, 2, E, 110_000_000n, 2) === 8n * SOL);
  check("loss clamped at margin", perpPayout(M, 3, E, 50_000_000n, 1) === 0n);
  const lossAt = (exit) => perpLoss(M, 2, E, exit, 1) >= (M * 8000n) / 10000n;
  check("liquidation triggers at -40% lev2", lossAt(60_000_000n) === true);
  check("no liquidation at -39% lev2", lossAt(61_000_000n) === false);
}

// --- idempotency model: bet PDA seeds include client bet_id; re-init must fail ---
{
  const seen = new Set();
  const place = (market, bettor, betId) => {
    const k = `${market}|${bettor}|${betId}`;
    if (seen.has(k)) return "REVERT: account already in use";
    seen.add(k); return "OK";
  };
  check("first bet ok", place("M", "A", 42) === "OK");
  check("double-submit reverts (no double debit)", place("M", "A", 42).startsWith("REVERT"));
  check("new bet_id ok", place("M", "A", 43) === "OK");
  check("other bettor same id ok (seeds bind bettor)", place("M", "B", 42) === "OK");
}

// --- cancel fee: 2% stays in pool (lib.rs cancel_bet) ---
{
  const amount = 10n * SOL, fee = (amount * 200n) / 10000n;
  check("cancel refund 9.8 of 10", amount - fee === 9_800_000_000n);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
