# PerpGuard Markets v2 — Design

**Narrative: "In our markets, the last moment doesn't matter — because nobody knows it."**

v2 is a strictly **additive** upgrade of the deployed devnet program
`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`. No existing account layout changes:
`PriceFeed`, `Market`, `Vault`, `Bet`, `WalletStats`, `PerpPosition` are byte-identical
to v1, and every v1 instruction keeps its exact account list and semantics for v1
markets. All v2 state lives in new PDA account types, so the live demo and every
existing market/feed/bet keep working across the upgrade.

New account types: `MarketV2Config` (`["v2cfg", market]`), `BetMeta` (`["betmeta", bet]`),
`PosMeta` (`["posmeta", position]`), `ResolutionProposal` (`["proposal", market]`).

The only edits to v1 instruction bodies are guards keyed on **new** `resolve_mode`
values (2 = candle+oracle, 3 = candle+attested): `place_bet`/`cancel_bet`/
`resolve_market`/`claim` revert with `UseV2Path` on candle markets, forcing them
through the slot-aware v2 paths. v1 markets (modes 0/1) are unaffected.

## 1. Candle-auction close (P0)

A candle market defines a betting window `[close_window_start_slot, close_window_end_slot)`.
Betting (`place_bet_v2`) stays open for the whole window and every bet records its
inclusion slot in `BetMeta.placed_slot`. After the window ends, anyone may crank
`resolve_candle`, which draws the effective close retroactively:

```
drawn_close = window_start + (u64(hash(window_end_slot)[0..8]) mod window_len)
```

The hash is read from the SlotHashes sysvar. The window-end slot's hash **does not
exist while betting is open**, so no bettor — including the market authority and
block producers acting before window end — can know which slot will be the effective
close. Last-second sniping is therefore worthless: a bet placed in the final slots
counts only if the drawn close lands after it, which is unknowable ex ante. This is
the candle-auction mechanism (as in Polkadot parachain auctions) applied to market
close.

Fallback: SlotHashes retains the last 512 slots. If resolution is cranked after the
exact window-end hash ages out, the program uses the oldest retained slot hash with
slot >= window_end. That hash also did not exist during the window (its slot is
>= window_end), so the unknowability property is preserved; only the entropy source
shifts. Resolution should still be cranked promptly (within ~512 slots ≈ 3–4 min).

Settlement: after the draw, anyone cranks `settle_candle_bet` per bet. A bet counts
iff `placed_slot <= drawn_close`; counted stakes accumulate into
`effective_yes_pool`/`effective_no_pool`. `claim_v2` requires
`settled_count == total_bets` before any payout (effective pools are final), pays
winners parimutuelly from the effective pools, and refunds excluded bets in full.

Invariants:
- No bet with `placed_slot > drawn_close` is ever counted (asserted in tests).
- Sum of counted payouts <= effective pool; sum of all payouts + refunds <= vault
  deposits (each refund is bounded by its own stake, which is in the vault).
- The drawn close is a deterministic function of the window-end hash; re-cranking
  cannot change it (`state` flips to resolved exactly once).

Outcome determination is unchanged from v1: oracle candle markets resolve from the
TWAP (>= 3 prints spanning >= window/2, permissionless); attested candle markets
resolve by authority or by the optimistic path below.

## 2. Oracle-lag guard (P0)

`place_bet_v2`, `open_perp_v2` and `close_perp_v2` reject when the latest print
deviates from the TWAP beyond a per-market band (`lag_threshold_bps`, default 300):

```
|latest - TWAP| * 10_000 <= TWAP * threshold_bps
```

Staleness (> 180 s) is rejected first. When the TWAP is not yet computable
(< 3 prints), the latest print is its own reference (deviation 0) — the guard
tightens automatically as history accumulates; perp entry still requires a
computable TWAP via `fresh_twap`.

Delayed-execution semantics: Solana executes transactions sequentially against the
state at their inclusion slot. A bet reads feed state **at its execution slot**,
never retroactively: a bet submitted before a print update but included after it
is evaluated against the post-update state (and rejected if the update breached
the band); a bet included before the update fills at pre-update state. There is
no stale-price fill. The inclusion slot is recorded in `BetMeta`, making the
execution point auditable.

Liquidation is deliberately **exempt** from the lag guard: blocking liquidation
during oracle stress would let bad positions linger, which is the worse failure.

## 3. Optimistic resolution (P1, attested mode)

For attested markets with `optimistic_enabled`:

1. `propose_outcome(outcome, bond)` — anyone posts a bond >= `min_bond_lamports`
   (escrowed in the proposal PDA) after close. The challenge window
   (`challenge_window_slots`) opens.
2. Unchallenged: after the window, `finalize_proposal` (permissionless) resolves
   the market with the proposed outcome and returns the bond. (A proposer reward
   from pool fees is a designed extension; tonight the bond return is the whole
   incentive, keeping pool conservation exact.)
3. `challenge_proposal(counter_bond >= bond)` — a challenger escrows a counter-bond
   inside the window (self-challenge rejected).
4. `arbitrate_proposal(decision)` — the market authority (the existing attested
   resolver) decides. The winner receives both bonds; the loser's bond is slashed
   to the winner. The market resolves with the decision.

Invariant: total paid out <= total pool + total bonds escrowed. Bonds are held in
the proposal PDA and paid only from there; pool payouts are unchanged parimutuel.
For candle markets, finalize/arbitrate additionally require the drawn close to
exist, so optimistic resolution composes with candle settlement.

## 4. Dutch liquidation bounty (P2)

`mark_liquidatable` (permissionless crank) stamps `PosMeta.liquidatable_since_slot`
the first time a position's loss reaches the 80% liquidation threshold.
`liquidate_v2` pays:

```
bounty = min(cap, base + growth_per_slot * (now_slot - liquidatable_since_slot))
```

capped also by the position margin. `base` is floored at market creation
(>= 10_000 lamports = 2x the base tx fee), so cranking always covers fees, and the
bounty grows until some keeper finds it worth taking — a Dutch auction for
liquidation work. If nobody marked the position, elapsed = 0 and the base bounty
applies, so liquidation never depends on the mark. Multi-keeper races are safe:
the first valid crank closes the position; the second reverts with
`PositionClosed` and pays nothing.

## 5. Invariants & attack tests

- **Conservation**: parimutuel payouts <= pool by construction (floor division;
  dust stays in vault). Candle payouts <= effective pool; refunds <= own stake.
  Optimistic payouts <= pool + bonds.
- **No double-claim**: `claimed`/`cancelled` flags + PDA-bound bet accounts;
  double-submit reverts at account init (idempotency keys in seeds, as v1).
- **TWAP halt**: resolution requires >= 3 prints spanning >= window/2
  (v1 rule retained; regression-tested). Deviation halting is keeper-side; the
  on-chain lag guard covers entry/exit.
- **Tests**: Rust unit tests (draw bounds, counted boundary, lag band edges,
  Dutch curve, conservation), JS sim tests (`tests/v2.test.js`, 36 checks incl.
  a 300-round randomized property sweep asserting conservation + exact refunds),
  v1 sim suite unchanged (`tests/sim.test.js`, 25/25), and a local-validator
  end-to-end suite driving the real program (candle lifecycle, lag rejection,
  optimistic finalize + arbitrate, Dutch bounty + multi-keeper).

## 6. Upgrade compatibility argument

- Account layouts: unchanged for all v1 types (verified by diff against
  `v1-lib.rs.bak`). Anchor deserialization of existing accounts is therefore
  identical pre/post upgrade.
- Instruction discriminators/account lists: v1 instructions unchanged; the only
  body edits are `resolve_mode <= 1` guards that cannot trigger on v1 markets.
- New instructions are purely additive; the demo's read paths (account fetches)
  and v1 write paths are untouched.
- Program ID and upgrade authority unchanged; upgrade is a standard
  BPFLoaderUpgradeable upgrade to the same program account.

## 7. Authority, multisig & timelock (recommendation)

Current state: upgrade authority is the single deploy wallet
`A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED`; market pause/resolution authority
is per-market (the creator). Before any mainnet value:

1. Move program upgrade authority to a Squads multisig (e.g. 2-of-3) and put
   upgrades behind a timelock (e.g. 48 h) so users can exit before code changes.
2. Separate roles: upgrade authority != market authority != feed authority.
3. Keep `set_paused` authority-only per market (already), and add a program-level
   pause only behind the multisig.
4. Renounce upgrade authority (make immutable) once the program stabilizes, or
   keep it multisig+timelock permanently — immutability is the stronger claim
   for a markets protocol.

Tonight this is documented, not implemented: devnet iteration speed matters more
than authority hardening, and no user funds are at risk on devnet.

## Roadmap (not in tonight's upgrade)

- Proposer reward from pool fees for unchallenged optimistic resolutions.
- Pyth/Switchboard-fed `PriceFeed` (the TWAP logic already abstracts the source).
- Trident fuzzing of the full instruction surface.
- Squads multisig + timelock for upgrade authority (above).

## Build status (Dec 8, 20:15 EET cutoff)

Per the hard cutoff rule, the upgrade was **not** deployed: the SBF build could not
be completed and E2E-tested in time, so the live v1 program remains untouched
(verified executable on devnet; existing feed/market accounts readable).

Blockers, in order: (1) crates.io fetch stalls through the sandbox proxy — solved by
vendoring all 203 locked crates (`/root/pg/vendor.tar.gz`, 21 MB; extract to
`vendor/` and point `.cargo/config.toml` at it, or build with the vendored tree at
`/root/pg/vendor`); (2) platform-tools v1.57 was absent from the cache and its
296 MB tarball download through the proxy arrived truncated twice — a fresh download
was restarted and is the only remaining build prerequisite; (3) `solana-test-validator`
panics in this sandbox (`io_uring` not permitted), so E2E testing runs against a
throwaway devnet program ID instead (`v2-tests/validator_test.py`, parameterized via
`PG_RPC`/`PG_PROG_KP`/`PG_MID_OFF`).

Test evidence at cutoff: v1 sim suite 25/25, v2 sim suite 36/36 (incl. 300-round
property sweep), Rust unit tests written (`v2_tests` in lib.rs) but not yet run,
devnet E2E script complete but not yet run. Next steps to ship: finish platform-tools
download → `cargo build-sbf --arch v3 --offline` → run `cargo test` + throwaway-ID
devnet E2E → upgrade same program ID → re-run candle + optimistic cycles on the real
ID. Wallet holds ~5.4 SOL devnet (buffer rent for ~500 KB ≈ 3.5 SOL, refundable
into ProgramData on upgrade).
