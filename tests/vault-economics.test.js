// PerpGuard vault-economics sim tests — skew fees, dynamic OI cap by vault
// health, and the insurance-fund cut. These mirror the formulas specified in
// ROADMAP.md ("Vault economics"); the on-chain program today enforces the
// simpler solvency cap (aggregate open notional <= vault backing). This file
// proves the v2 economics are internally consistent before they are coded
// into the program: conservation, monotonicity, and shortfall handling.
// No dependencies: `node tests/vault-economics.test.js`.
"use strict";
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log(`PASS  ${name}${detail ? "  (" + detail + ")" : ""}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? "  (" + detail + ")" : ""}`); }
}
const SOL = 1_000_000_000n;
const BPS = 10000n;

// ---------------------------------------------------------------------------
// Skew fee (ROADMAP.md §1): opening a perp position pays
//   fee = notional * (base_bps + skew_bps * skew_after) / 10000
// where skew_after = |net_oi_after| / max(vault, 1) clamped to [0, 1],
// charged only on the portion that increases |net_oi|; the portion that
// reduces skew earns a rebate of rebate_bps (capped at the base fee, so the
// net fee never goes negative). Fees split: insurance_cut_bps to the
// insurance fund, remainder to the vault (LP yield).
// ---------------------------------------------------------------------------
const BASE_BPS = 10n;      // 0.10%
const SKEW_BPS = 90n;      // up to +0.90% at full skew
const REBATE_BPS = 5n;     // 0.05% rebate for skew-reducing flow
const INSURANCE_CUT_BPS = 1000n; // 10% of fees to insurance

function skewFee({ notional, netOiBefore, direction, vault }) {
  // direction: +1 long, -1 short. netOi signed (long positive).
  const signed = direction > 0 ? notional : -notional;
  const netAfter = netOiBefore + signed;
  const absBefore = netOiBefore < 0n ? -netOiBefore : netOiBefore;
  const absAfter = netAfter < 0n ? -netAfter : netAfter;
  const increase = absAfter > absBefore ? absAfter - absBefore : 0n;
  const decrease = absBefore > absAfter ? absBefore - absAfter : 0n;
  const v = vault > 0n ? vault : 1n;
  const skewAfterBps = absAfter * BPS > v * BPS ? BPS : (absAfter * BPS) / v;
  const rateBps = BASE_BPS + (SKEW_BPS * skewAfterBps) / BPS;
  let fee = (increase * rateBps) / BPS + ((notional - increase) * BASE_BPS) / BPS;
  const rebate = (decrease * REBATE_BPS) / BPS;
  fee = fee > rebate ? fee - rebate : 0n;
  const insurance = (fee * INSURANCE_CUT_BPS) / BPS;
  return { fee, insurance, toVault: fee - insurance, netAfter };
}

{
  const vault = 100n * SOL;
  const flat = skewFee({ notional: 10n * SOL, netOiBefore: 0n, direction: 1, vault });
  const skewed = skewFee({ notional: 10n * SOL, netOiBefore: 50n * SOL, direction: 1, vault });
  check("skew fee rises with existing skew", skewed.fee > flat.fee,
    `flat ${flat.fee} vs skewed ${skewed.fee}`);
  const reducing = skewFee({ notional: 10n * SOL, netOiBefore: 50n * SOL, direction: -1, vault });
  check("skew-reducing trade pays less than skew-increasing", reducing.fee < skewed.fee,
    `reducing ${reducing.fee} vs increasing ${skewed.fee}`);
  check("fee split conserves (insurance + vault = fee)",
    flat.insurance + flat.toVault === flat.fee && skewed.insurance + skewed.toVault === skewed.fee);
  check("insurance cut is 10% of fee", flat.insurance === flat.fee / 10n || flat.insurance === (flat.fee * 1000n) / BPS);
  // full-skew ceiling: rate never exceeds base+skew = 100bps of the increasing portion
  const maxed = skewFee({ notional: 10n * SOL, netOiBefore: 1000n * SOL, direction: 1, vault });
  check("fee rate capped at 100bps of notional", maxed.fee <= (10n * SOL * 100n) / BPS,
    `${maxed.fee} <= ${(10n * SOL * 100n) / BPS}`);
  check("fee never negative under rebate", reducing.fee >= 0n);
  // monotonic in notional at fixed skew
  const small = skewFee({ notional: 1n * SOL, netOiBefore: 50n * SOL, direction: 1, vault });
  check("fee monotonic in notional", small.fee < skewed.fee);
}

// ---------------------------------------------------------------------------
// Dynamic OI cap by vault health (ROADMAP.md §2):
//   health h = vault / (vault + open_notional)   in (0, 1]
//   cap_multiplier m(h) = 1 + 2h                  (3x when idle, ->1x stressed)
//   oi_cap = vault * m(h)
// A new position is allowed iff oi_after <= oi_cap computed at the
// post-trade health. Existing positions are never force-closed by the cap
// (grandfathering); the cap only gates new risk.
// ---------------------------------------------------------------------------
function oiCap(vault, openNotional) {
  // m = 1 + 2h, h = vault/(vault+oi)  =>  cap = vault * (1 + 2*vault/(vault+oi))
  const denom = vault + openNotional;
  if (denom === 0n) return 0n;
  return vault + (2n * vault * vault) / denom;
}
function canOpen(vault, openNotional, newNotional) {
  const after = openNotional + newNotional;
  return after <= oiCap(vault, after);
}
{
  const vault = 100n * SOL;
  check("idle vault cap = 3x vault", oiCap(vault, 0n) === 300n * SOL, `${oiCap(vault, 0n)}`);
  check("cap declines as OI grows", oiCap(vault, 100n * SOL) < oiCap(vault, 0n),
    `${oiCap(vault, 100n * SOL)} < ${oiCap(vault, 0n)}`);
  check("cap floor approaches 1x vault under stress", oiCap(vault, 10000n * SOL) >= vault && oiCap(vault, 10000n * SOL) < 110n * SOL,
    `${oiCap(vault, 10000n * SOL)}`);
  check("small position allowed in healthy vault", canOpen(vault, 0n, 10n * SOL));
  check("position breaching stressed cap refused", !canOpen(vault, 190n * SOL, 50n * SOL),
    `cap at 240 SOL OI = ${oiCap(vault, 240n * SOL)}`);
  check("cap never below current OI blocks only new risk (grandfathering)",
    oiCap(vault, 250n * SOL) < 250n * SOL && canOpen(vault, 250n * SOL, 0n) === false);
  // today's on-chain rule (oi <= vault) is stricter than the v2 cap at low OI:
  // v2 deliberately allows up to 3x when idle because skew fees + insurance
  // now price the tail risk the flat cap used to forbid.
  check("v2 cap at idle exceeds today's flat 1x rule (priced, not forbidden)", oiCap(vault, 0n) > vault);
  // vault growth raises the cap (LP deposits unlock capacity)
  check("larger vault -> larger cap", oiCap(200n * SOL, 0n) > oiCap(vault, 0n));
}

// ---------------------------------------------------------------------------
// Insurance fund (ROADMAP.md §3): liquidation bounties and skew fees pay
// INSURANCE_CUT_BPS into the fund. When a winning perp payout exceeds the
// vault's available balance, the shortfall draws insurance first; any
// residual shortfall haircuts payouts pro-rata. Insurance never goes
// negative; total paid never exceeds vault + insurance.
// ---------------------------------------------------------------------------
function settlePayouts(owed /* bigint[] */, vaultAvail, insurance) {
  const totalOwed = owed.reduce((a, b) => a + b, 0n);
  const totalAvail = vaultAvail + insurance;
  let paid;
  if (totalOwed <= vaultAvail) {
    paid = owed.slice();
  } else if (totalOwed <= totalAvail) {
    paid = owed.slice(); // insurance covers the shortfall in full
  } else {
    paid = owed.map((o) => (totalOwed === 0n ? 0n : (o * totalAvail) / totalOwed));
  }
  const totalPaid = paid.reduce((a, b) => a + b, 0n);
  const fromInsurance = totalPaid > vaultAvail ? totalPaid - vaultAvail : 0n;
  return { paid, totalPaid, insuranceAfter: insurance - fromInsurance };
}
{
  const ok = settlePayouts([10n * SOL, 5n * SOL], 100n * SOL, 20n * SOL);
  check("solvent vault pays in full, insurance untouched",
    ok.totalPaid === 15n * SOL && ok.insuranceAfter === 20n * SOL);
  const covered = settlePayouts([80n * SOL, 40n * SOL], 100n * SOL, 30n * SOL);
  check("shortfall covered by insurance pays in full",
    covered.totalPaid === 120n * SOL && covered.insuranceAfter === 10n * SOL,
    `insurance 30 -> ${covered.insuranceAfter / SOL} SOL`);
  const haircut = settlePayouts([80n * SOL, 40n * SOL], 100n * SOL, 5n * SOL);
  check("residual shortfall haircuts pro-rata, never overpays",
    haircut.totalPaid <= 105n * SOL && haircut.insuranceAfter >= 0n,
    `paid ${haircut.totalPaid / SOL} SOL of 120 owed`);
  check("haircut is pro-rata (2:1 owed -> 2:1 paid within rounding)",
    haircut.paid[0] >= haircut.paid[1] * 2n - 2n && haircut.paid[0] <= haircut.paid[1] * 2n + 2n,
    `${haircut.paid[0]} vs ${haircut.paid[1]}`);
  const empty = settlePayouts([], 100n * SOL, 5n * SOL);
  check("no payouts owed -> nothing moves", empty.totalPaid === 0n && empty.insuranceAfter === 5n * SOL);
  // liquidation bounty cut: 1% bounty, 10% of it to insurance
  const bounty = (10n * SOL * 100n) / BPS; // 1% of 10 SOL margin
  const cut = (bounty * INSURANCE_CUT_BPS) / BPS;
  check("liquidation bounty insurance cut = 10% of bounty", cut === bounty / 10n,
    `bounty ${bounty}, cut ${cut}`);
}

// ---------------------------------------------------------------------------
// Combined scenario: fees fund insurance; insurance absorbs a tail payout.
// ---------------------------------------------------------------------------
{
  let vault = 100n * SOL, insurance = 0n, netOi = 0n;
  for (let i = 0; i < 20; i++) {
    const r = skewFee({ notional: 10n * SOL, netOiBefore: netOi, direction: 1, vault });
    vault += r.toVault; insurance += r.insurance; netOi = r.netAfter;
  }
  check("20 skewed opens fund insurance from fees", insurance > 0n, `insurance ${insurance} lamports`);
  check("vault grew by retained fees", vault > 100n * SOL);
  // tail event: winners owed more than vault alone holds
  const owed = [vault + insurance / 2n];
  const s = settlePayouts(owed, vault, insurance);
  check("tail payout covered by vault+insurance combined", s.totalPaid === owed[0]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
