# PerpGuard Roadmap — program v2 designs

> Everything in this file is **designed and sim-tested, not deployed**. The
> live devnet program (`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`)
> enforces today's rules: flat solvency cap (open notional ≤ vault backing),
> parimutuel claims bound to bet PDAs, plain on-chain TWAP. Each section
> below states what ships in v2, the exact formulas, and what proves the
> design tonight (sim tests) vs what remains (program change + audit).

| Item | Tonight | v2 |
|---|---|---|
| Skew fees | Formula + sim tests (`tests/vault-economics.test.js`) | `open_perp` fee path |
| Dynamic OI cap | Formula + sim tests | Replaces flat cap in `open_perp` |
| Insurance fund | Formula + sim tests | Fund account + shortfall waterfall |
| LP shares | Design only (this file) | Share mint + deposit/withdraw |
| YES/NO SPL tokens | Interface design only (this file) | Mint-on-bet + redeem instructions |
| Session keys | Design only (this file) | `SessionGrant` PDA + session bet path |
| On-chain trimmed TWAP | Keeper-side live (`pyth-keeper/smart_twap.py`) | `compute_twap` v2 |
| CPI `check_trade()` | Client-side SDK (`sdk/`) | Program instruction for CPI callers |

## 1. Vault economics

Today's perp vault is a flat backstop: aggregate open notional may not
exceed vault balance, winners are paid from the vault, and the vault earns
nothing for bearing tail risk. V2 prices the risk instead of only capping it.

### Skew fee

Opening a position pays a fee on the portion of notional that *increases*
the vault's directional skew; flow that reduces skew pays the base rate
minus a rebate:

```
skew_after   = min(|net_oi_after| / vault_balance, 1)
rate_bps     = 10 + 90 * skew_after                      (0.10% .. 1.00%)
fee          = increase * rate_bps/10000
             + (notional - increase) * 10/10000
             - decrease * 5/10000                        (rebate, floored at 0)
```

where `increase`/`decrease` are the changes in `|net_oi|` caused by the
trade. Fees split **90% to the vault (LP yield) / 10% to the insurance
fund**. Sim-proven properties: fee rises with existing skew, skew-reducing
flow pays strictly less, the rate caps at 100 bps, the split conserves, and
the fee is monotonic in notional.

### Dynamic OI cap by vault health

```
health h     = vault / (vault + open_notional)           in (0, 1]
multiplier   = 1 + 2h                                    (3x idle -> 1x stressed)
oi_cap       = vault * multiplier
new position allowed iff oi_after <= oi_cap(oi_after)
```

The cap is evaluated at post-trade health, declines monotonically as OI
grows, and floors at ~1× vault under stress. Existing positions are
grandfathered — the cap gates new risk only, never force-closes. Allowing
3× at idle (vs today's flat 1×) is deliberate: skew fees and the insurance
fund now price and absorb the tail the flat cap used to forbid outright.
LP deposits raise the cap directly (cap scales with vault).

### Insurance fund

Funded by 10% of skew fees and 10% of liquidation bounties. Payout
waterfall at settlement: (1) vault available balance; (2) insurance fund
covers shortfall in full while it lasts; (3) any residual shortfall
haircuts payouts pro-rata. Invariants sim-proven: insurance never goes
negative, total paid never exceeds vault + insurance, haircuts are
pro-rata, and a solvent vault never touches the fund.

### LP shares (design only)

Vault depositors receive share tokens (`pGLP`) minted at
`shares = deposit * total_shares / vault_nav` (first deposit 1:1), where
NAV = vault balance + insurance balance − reserved worst-case liability on
open positions. Withdrawals burn shares for the NAV share, subject to a
utilization gate: withdrawals that would push `oi_cap` below current OI
are queued until positions close (prevents LP bank-runs from stranding
open perps). Fees accrue to NAV, so LP yield = skew fees + liquidation
residuals − tail payouts. Not sim-tested tonight: share accounting needs
the v2 vault account layout first; the economics above are the inputs it
will price.

## 2. YES/NO SPL outcome tokens (interface design)

Today a bet is a PDA (`["bet", market, bettor, bet_id]`) — safe, but not
transferable: a bettor cannot sell a position before close. V2 mints SPL
outcome tokens so positions become tradable (and composable with the
pm-AMM side):

- **Mints:** two SPL mints per market, PDAs
  `["outcome", market, side]` (side 1 = YES, 2 = NO), mint authority = the
  market PDA, freeze authority = market PDA (freeze on resolution to stop
  post-close transfers from racing redemption), 6 decimals matching the
  price scale convention.
- **Mint on bet:** `place_bet` additionally mints `amount` outcome tokens
  of the chosen side to the bettor's ATA. The bet PDA remains the
  accounting record (caps, stats, idempotency unchanged); tokens are the
  transferable claim on it. Caps are enforced at mint time exactly as
  today — transferring tokens does not create new exposure, it moves the
  claim, and redemption pays the token holder.
- **Redeem on resolution:** `redeem` burns winning-side tokens and pays
  `burned * total_pool / winning_supply` from the vault (the same
  parimutuel formula `claim` uses today, with supply replacing per-bet
  amounts). Losing tokens burn for 0. Empty winning side: both sides
  redeem 1:1 (refund-all, mirroring today's rule). Redemption is
  permissionless for the token holder; double-redeem is impossible because
  redemption burns.
- **Why design-only tonight:** mint authority + burn-based redemption is a
  new solvency surface (supply accounting vs pool accounting must agree to
  the lamport under every interleaving, including cancel-bet burns). It
  needs its own invariant suite and audit pass; bolting it on in the final
  hours would risk the solvency guarantees the live program proves today.

## 3. Session keys (design)

Retail UX blocker: every bet needs a wallet popup. V2 adds scoped session
keys:

- `SessionGrant` PDA `["session", wallet, session_pubkey]`, created by the
  main wallet once: fields `max_per_bet`, `budget_total` (decremented per
  bet), `expiry_slot`, `market_allowlist_hash` (or all-markets flag),
  `revoked`.
- `place_bet_session` verifies the grant (session key signs; grant PDA
  binds wallet + session key + limits), enforces the same caps/cutoff as
  `place_bet` against the *main wallet's* stats, and decrements the budget.
  Claims and withdrawals always require the main wallet — a compromised
  session key can only place bounded bets, never extract funds.
- Revocation is a single main-wallet instruction; expiry is slot-based so
  no keeper is needed to enforce it. Session keys are the betting
  equivalent of the keeper's role-scoped keys: least authority, bounded
  blast radius.

## 4. Jito bundles & Light Protocol (rationale)

- **Jito bundles:** two flows gain from atomic bundling. (1) Liquidation:
  bundle `push_price` (keeper) + `liquidate` so the liquidation lands
  against the print that triggered it, removing the race where a position
  recovers or worsens between observation and landing; the 1% bounty funds
  the tip. (2) Resolve + claim: a crank bundles resolution with its own
  claim so the resolver is paid for cranking in the same atomic unit.
  Bundles are an optimization, never a dependency — every instruction
  remains individually submittable.
- **Light Protocol (ZK compression):** the dominant per-bet cost today is
  PDA rent (bet + stats accounts). Compressed accounts would cut bet
  creation cost by ~100×, making sub-cent retail bets viable — the exact
  market PerpGuard targets. Tradeoff: an indexer/prover dependency for
  state reads, which the guard checks would need to handle fail-closed
  (stale proof = rejected bet, mirroring the stale-feed rule). Planned for
  the bet/stats accounts only; market, feed, and vault stay regular
  accounts (they are read on every instruction and are few).

## 5. Settlement & composability (cross-references)

- **On-chain trimmed TWAP:** move the keeper-side robust variants
  (`pyth-keeper/smart_twap.py`, backtested Dec 8: +40% spike moves trimmed
  TWAP +0.01% vs plain TWAP +3.87%) into `compute_twap`. The 16-print ring
  makes the sort trivial on-chain; the blocker is redeploy + re-audit, not
  compute. Until then the keeper's print selection + deviation halt are
  the live defense and plain TWAP bounds any single print.
- **CPI `check_trade()`:** expose the guard evaluation as an instruction
  returning allowed/reasons via return data, so other programs (starting
  with pm-AMM frontends) can enforce PerpGuard caps atomically. The SDK
  (`sdk/`) is the client-side version of exactly this surface.
- **Multi-keeper feeds:** replace the single feed authority with M-of-N
  keeper prints (median-of-keepers at ingest, deviation halt between
  keepers). The smart-TWAP deviation layer is the prototype of the
  inter-keeper check.
