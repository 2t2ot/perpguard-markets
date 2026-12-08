# PerpGuard Markets — Security Policy & Security Model

**Scope:** the PerpGuard guard program (`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`, Solana **devnet**), the Pyth TWAP keeper (`pyth-keeper/`), the pm-AMM integration layer (`pmamm/`), and the demo frontend (`app/index.html`).

**Status, stated plainly:** PerpGuard is a hackathon build running on **devnet with test assets only — no real funds, no mainnet deployment**. It has **not** had a third-party audit. This document describes the security model as built and verified on devnet, including its residual risks. Our framing throughout: **guards reduce manipulation risk; they do not eliminate it.** No guard in this system should be read as a guarantee.

---

## 1. Security model — trust boundaries

PerpGuard is a layered system. Each layer has a different trust assumption, and we name them explicitly rather than claiming the whole stack is "trustless."

| Component | Role | Trusted for | NOT trusted for |
|---|---|---|---|
| **Pyth push feeds** (devnet `PriceUpdateV2` accounts) | Source of prices | Publishing signed, fully-verified price updates | Liveness/freshness — a feed can go stale (Pyth's own BTC/USD devnet feed was ~47.7 h stale on Dec 8); the keeper must detect and reject that |
| **Pyth TWAP keeper** (`pyth-keeper/perpguard_pyth_keeper.py`) | Reads Pyth accounts, applies ingest guards G1–G8, pushes accepted prints via `push_price`, cranks resolution | Liveness (prints keep flowing); honesty of the prints it pushes is *checked*, not assumed (see feed authority below) | Settlement outcome — `resolve_market` computes the TWAP on-chain; the keeper cannot choose the outcome, and anyone can crank resolution |
| **Feed authority** (the keypair that owns a `PriceFeed` PDA) | Sole writer to a feed (`push_price` is `has_one = authority` in `programs/perpguard/src/lib.rs`) | The *content* of prints written to its feed — this is the system's main trust assumption today (see §3) | Moving settlement with a single print — on-chain TWAP (≥3 prints spanning ≥½ the window) bounds any one print's weight |
| **Market authority** (creator of a market) | Sets question, strike, close time, caps, TWAP window, and chooses the feed; can pause its market; resolves attested-mode markets | Attested-mode outcomes (by design — attested mode is explicitly trusted); honest market parameters (a creator can pick a weak strike/feed — parameters are public on-chain for users to inspect before betting) | Oracle-mode outcomes — in oracle mode the authority has **no override**: `resolve_market` ignores caller identity and settles from the on-chain TWAP |
| **PerpGuard guard program** (Anchor, devnet) | Enforces caps, cutoff, idempotency, TWAP settlement, parimutuel claims, perp margin/liquidation | Correct execution of its invariants (covered by 25 invariant tests + live attack proofs; **not yet audited**) | — |
| **PREDICT pm-AMM program** (`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`) | Pricing, pooling, swap solvency, claims for pm-AMM markets | Its own invariants (third-party program; we integrate via its SDK and verify fee/claim behaviour from on-chain deltas) | Resolution truth — pm-AMM `resolveMarket` is creator-authority; PerpGuard feeds it a TWAP outcome, but the pm-AMM itself trusts the resolving authority |
| **Demo frontend / burner wallet** | Browser UI; optional in-browser devnet burner | Nothing — it holds only devnet test keys, created in-browser | Mainnet anything: there is no mainnet path in the UI (see §5) |

### What is trustless vs trusted

**Trustless (enforced by the guard program, no key can override):**
- Oracle-mode settlement math: TWAP over ≥3 prints spanning ≥½ the window, computed on-chain (`compute_twap`); resolution is permissionless — any wallet can crank it, and the cranker cannot steer the result. Verified live: both Dec 8 Pyth-cycle resolutions were cranked by a non-authority wallet.
- Per-wallet caps (absolute max bet + 30% side-pool share), Clock-enforced betting cutoff, idempotent bet PDAs (client `bet_id` in the seeds — a double-submit reverts instead of double-debiting).
- Parimutuel solvency: payouts are bounded by the real pool by construction; an empty winning side refunds all stakes.
- Perp-lite risk rules: fresh TWAP (<180 s) required to open/close/liquidate, losses clamped to margin, aggregate notional capped by vault backing, permissionless liquidation at 80% margin loss with a 1% keeper bounty.

**Trusted (named, with mitigations in §3):**
- The **feed authority**'s print content (today: our keeper key pushing Pyth-sourced prints; production: multiple independent keepers + on-chain-verified feeds — roadmap).
- **Attested-mode** market authorities (trusted by design; oracle mode is the trustless path, and the UI/README label the modes).
- The **program upgrade authority** (`A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED`, the deploy wallet): the devnet program is upgradeable, so whoever holds that key can replace the program. Acceptable on devnet; a mainnet deployment would require a multisig/timelock or an immutability decision, plus an audit first (roadmap gate).
- The **pm-AMM program and its resolving authority** for pm-AMM-side settlement (see table above).

---

## 2. Guard set (summary)

Full table with live accept/reject evidence: `pyth-keeper/GUARDS.md`.

- **Ingest (keeper, before a print can enter the TWAP):** G1 receiver-ownership + `PriceUpdateV2` discriminator, G2 feed-id match, G3 full verification (level 1), G4 exponent ∈ [−18, 0], G5 price > 0, G6 age ≤ 180 s (future prints >30 s rejected), G7 confidence ≤ 50 bps, G8 ≤5% deviation from the rolling median of accepted prints. A failing print is skipped and logged — never pushed, never guessed.
- **Settlement (on-chain):** G9 TWAP sufficiency (≥3 prints, ≥½ window span, else `InsufficientPriceHistory`), G10 permissionless crank with no admin override in oracle mode, G11 time-weighting (a +40% last print moved live settlement +3.32%).
- **Pre-trade (on-chain):** P1 fresh TWAP for perp actions, P2 per-wallet caps, P3 Clock cutoff, P4 idempotent bets, P5 solvency/vault backing, P6 TWAP-priced perp entry/exit with margin clamping, P7 permissionless liquidation, P8 authority pause (blocks new bets/positions; claims and closes stay live so funds are never trapped).

---

## 3. Threat model

Each threat lists the mitigation as built and the **honest residual risk**. Guards reduce these risks; none is reduced to zero.

**How to read the guard stack (economics first):** the manipulation killer is *economics* — TWAP time-weighting (and, in program v2, candle-auction close: "the last moment doesn't matter — because nobody knows it") makes moving settlement cost roughly window-length × capital, so attacks stop being profitable before they stop being possible. Caps and cutoffs are **rate-limiting**: they bound how fast flow can arrive and how much one wallet can hold, raising the attacker's cost and time, but they are not the wall — the settlement economics are. Ingest guards (G1–G8) are hygiene: they keep garbage data out so the economics operate on real prints.

| # | Threat | Mitigation (as built) | Residual risk (honest) | Status |
|---|---|---|---|---|
| T1 | Last-minute oracle manipulation (spike print at the bell) | G8 ingest spike rejection (≤5% vs rolling median) + on-chain TWAP (≥3 prints, ≥½ window) + permissionless crank, no oracle-mode admin override; program v2 adds candle-auction close (randomized close moment) | Sustained multi-print manipulation across the full window still moves settlement; margin depends on print density, crank latency, strike distance (our failed first attempt flipped a tight strike by $0.20). Candle close raises cost further once live. | TWAP+G8 **LIVE** (devnet proofs); candle close **TESTED-LOCAL** (implemented + sim-proven; upgrade not deployed — SBF build blocked, live program untouched) |
| T2 | Stale oracle / stale-price trading | G6 staleness ≤180 s at ingest; on-chain fresh-TWAP requirement + `InsufficientPriceHistory` (6020) — fail-closed | Liveness: if all print sources stall, markets wait unresolved and perps can't close until prints resume. Delay, not loss. | **LIVE** (stale-BTC rejections; 6020 block) |
| T3 | Whale flow at the bell | Per-wallet caps (absolute + 30% side share) + Clock cutoff — **rate-limiting**, not a wall; pm-AMM side: price band, liquidity floor, 800 bps impact cap | Sybil flow across many wallets is priced, not prevented; pm-AMM guard layer binds our frontend/runner, not direct program callers (pm-AMM solvency check still applies on-chain). Candle close (v2) removes the known bell to aim at. | Caps **LIVE** (6011/6012 blocks); candle close per v2 report |
| T4 | Double-submit / replay | `bet_id` in bet PDA seeds — replay reverts; claims PDA-bound, single-claim enforced | A buggy client minting a fresh `bet_id` per retry can place two intentional-looking bets. | **LIVE** (tests + fault-injection double-submit case) |
| T5 | Keeper / feed-authority compromise | Narrow keeper powers (own feeds only; cannot override TWAP, move vault funds, or resolve others' attested markets); permissionless design removes keeper liveness trust | **Largest residual trust assumption today:** sustained false prints from a compromised feed key across a full window would move settlement for markets on that feed. Devnet keeper payer = upgrade authority (key overlap). Production: independent keepers, on-chain-verified feeds, key separation. | Partially mitigated; production fix = roadmap |
| T6 | RPC failure / infra outage | Multi-endpoint rotation, HTTP-polling confirm, simulate-first sends; demo labels snapshot fallback | Print flow pauses during outage → T2 liveness risk. No fund risk. | **LIVE** (rotation + recovery runs) |
| T7 | Program bugs (unaudited code) | 25 invariant tests, live attack proofs, independent QA recompute, fault-injection suite | **No third-party audit.** Tests mirror math, not proof. Mainnet gated on audit + bug bounty. | Open — roadmap gate |
| T8 | Authority-trusted resolution (attested mode; pm-AMM creator-key resolve) | Oracle mode removes the authority from settlement entirely; attested mode is labeled trusted; program v2 optimistic resolution (bond + challenge window) targets this directly | Until optimistic resolution is live, attested/pm-AMM-authority outcomes trust the resolver. If/when v2 optimistic resolution ships with tx evidence, this residual shrinks to bond-economics risk. | Oracle mode **LIVE**; optimistic resolution **TESTED-LOCAL** (sim-proven; not deployed — on-chain E2E pending) |

Detail per threat follows.

### T1. Last-minute oracle manipulation (spike print at the bell)
- **Mitigation:** three independent layers. (a) Keeper G8 rejects a print >5% from the rolling median at ingest. (b) On-chain TWAP time-weights ≥3 prints over ≥½ the window, so one print's weight is bounded by its time share. (c) Resolution is permissionless and oracle mode has no admin override, so the attacker gains nothing by being the cranker.
- **Live proof (Dec 8):** a +40% spike print ($82.60 vs fair $59.00) was rejected by G8 (40.25% deviation vs 5% limit); with the keeper deliberately bypassed via a raw authority push, on-chain TWAP settled at $60.96 (+3.32%), outcome unchanged (NO), attacker's stake lost. Spike tx `4c2Bs8UG…`, resolve tx `3G6hjSVL…` (`guard-demo/GUARD-BLOCK-DEMO.md`). Unit equivalent: $200 last print vs $142.50 market → TWAP $143.70 (`tests/sim.test.js`).
- **Residual risk:** a *sustained* multi-print manipulation across the full TWAP window still moves settlement — TWAP raises the attack cost roughly by the window length, it does not make it infinite. Print density, crank latency, and strike distance decide the margin: our own first attempt against a tighter 1.15× strike flipped by $0.20 after early prints aged out (kept in the evidence for honesty). A compromised **feed authority** (T5) can push sustained false prints; production mitigation is multiple independent keepers and on-chain-verified Pyth/Switchboard feeds (roadmap).

### T2. Stale oracle / stale-price trading
- **Mitigation:** keeper G6 rejects prints older than 180 s at ingest; on-chain, perp open/close/liquidate revert unless the newest print is <180 s old (`FEED_MAX_STALE_SECS`), and `resolve_market` reverts with `InsufficientPriceHistory` (6020) unless ≥3 prints span ≥½ the window. The system **fails closed**: no fresh prints → no settlement, no perp trading — never a guessed or stale settlement.
- **Live proof (Dec 8):** Pyth's BTC/USD devnet feed was ~47.7 h stale (171,862 s at first rejection, growing); the keeper rejected it on G6 every cycle while accepting fresh SOL/USD prints. A resolve attempt on a 2-print feed reverted on-chain (6020).
- **Residual risk:** fail-closed means *liveness* risk — if all keepers/feed sources stall, markets wait unresolved and perp positions cannot be closed until prints resume. Funds are not lost (claims/closes are not pause-gated; stakes remain in the vault), but users bear delay. Production needs keeper redundancy (roadmap).

### T3. Whale flow (buying the outcome at the bell)
- **Mitigation (rate-limiting, honestly framed):** per-wallet absolute max bet + 30% side-pool share cap (enforced on-chain in `place_bet` via `WalletStats`), plus a Clock-enforced cutoff — bets at/after `close_time` revert. Caps are **rate-limiting**: they bound flow speed and single-wallet share, raising the cost and time of a bell attack; they do not by themselves make it unprofitable. The manipulation killer is settlement economics — TWAP time-weighting today, and candle-auction close in program v2 ("the last moment doesn't matter — because nobody knows it": a randomized close removes the known bell a whale aims at, so flow must be sustained and priced across the window instead of sniped at the end). On the pm-AMM side, the pre-trade guard layer (`pmamm/guard.cjs`) adds a price band [2%, 98%], a liquidity floor, and an 800 bps price-impact cap before any swap is signed.
- **Live proof (Dec 8):** a 0.03 SOL bet over a 0.02 SOL max reverted (`InvalidAmount`, 6011); a bet taking the wallet to 33.3% of the side pool reverted (`PositionCapExceeded`, 6012); a within-cap 0.008 SOL bet (25.9%) succeeded — the guard blocks whales, not normal flow.
- **Residual risk:** caps are per-wallet, not per-person — a whale can split flow across many wallets (Sybil). The share cap bounds any single wallet, and the cutoff removes the last-second window, but coordinated multi-wallet flow is only *priced*, not prevented. The pm-AMM-side guard layer is client-side: it protects users of our frontend/runner, it does not bind a trader calling the pm-AMM program directly (the pm-AMM's own on-chain solvency check still applies to every swap).

### T4. Double-submit / replay (retried transaction double-debits)
- **Mitigation:** the client `bet_id` is part of the bet PDA seeds (`[b"bet", market, bettor, bet_id]`). Re-submitting the same bet re-initializes an existing account and reverts instead of debiting twice. Claims are bound to the bet PDA (`has_one = bettor`, `has_one = market`) and a claimed/cancelled bet cannot be claimed again (`BetSettled`).
- **Evidence:** idempotency is covered in `tests/sim.test.js` (double-submit reverts; seeds bind the bettor) and exercised throughout the Dec 8 runs (192 recorded pm-AMM sigs + 46 guard-program txs, all confirmed exactly once — `pmamm/TRACTION.md`, `pyth-keeper/RUN-LOG.md`).
- **Residual risk:** idempotency protects against *the same* `bet_id` being replayed; a client that generates a fresh `bet_id` per retry (buggy frontend) can still place two intentional-looking bets. The demo frontend generates one `bet_id` per user action; production clients must do the same.

### T5. Keeper / feed-authority compromise
- **Mitigation:** the keeper's power is narrow by construction. It can only push prints to feeds it owns and crank resolutions anyone can crank. It cannot override a TWAP outcome, move vault funds, change caps, or resolve attested markets it doesn't own. A *withholding* keeper (liveness attack) is mitigated by permissionless design: anyone can run a keeper against their own feed, and once prints exist, resolution needs no keeper at all. The keeper's *program-level* powers are scoped to its own feeds, but on devnet its payer wallet is also the upgrade authority — a named gap with a pre-mainnet fix (§4).
- **Residual risk:** a compromised feed-authority key can push false prints to its feed. A single false print is bounded by TWAP time-weighting (T1 proof), but sustained false prints across a full window *would* move settlement for markets bound to that feed. This is the system's largest residual trust assumption today. Production mitigations (roadmap): multiple independent keepers with median-of-feeds settlement, on-chain Pyth/Switchboard verification instead of authority-pushed prints, and feed-authority key rotation (§4). Users can inspect a market's feed authority on-chain before betting — market parameters and the feed PDA are public.

### T6. RPC failure / infrastructure outage
- **Mitigation:** the keeper rotates across multiple devnet RPC endpoints and confirms transactions by HTTP polling (simulate-first, so deterministic failures never burn fees); the demo frontend labels stale/snapshot data as such when RPC is unreachable rather than presenting it as live. On-chain state is unaffected by RPC outages — markets, pools, and positions persist, and settlement resumes when any RPC path returns.
- **Residual risk:** during an RPC outage the keeper cannot push prints (→ T2 liveness risk) and users cannot transact. Devnet RPC is best-effort infrastructure; production would need dedicated RPC with failover. No funds are at risk from RPC failure itself — the failure mode is delay, not loss.

### T7. Program bugs (unaudited code)
- **Mitigation:** 25 dependency-free invariant tests mirror the on-chain math (parimutuel conservation, cap boundaries, TWAP sufficiency, margin clamping, liquidation thresholds, idempotency); every guard claim in this document is backed by a live devnet transaction or a test; an independent QA pass recomputed traction numbers from raw RPC data (`QA-NUMBERS.md` in the project repo). Checked arithmetic (`u128` intermediates, `saturating_sub` where appropriate) and Anchor account constraints (`has_one`, PDA seeds, signer checks) are used throughout `lib.rs`.
- **Residual risk:** **no third-party audit has been performed.** Tests mirror the math; they are not a proof, and they do not cover Anchor account-validation edge cases exhaustively. A mainnet deployment is gated on a full audit + public bug bounty (roadmap). Until then: devnet only, test assets only.

---

## 4. Credential handling

- **No seed phrases, ever.** PerpGuard never asks users for a seed phrase or private key — in the demo, in support, or anywhere else. Anyone asking for one is not us. Users sign with their own wallet (Phantom/Solflare) or use the in-browser devnet burner (below).
- **Burner wallet (demo only):** "Try instantly" generates a throwaway devnet keypair in the browser and funds it with devnet test assets. It exists so judges can trade without an extension. It holds no real value, is never used on mainnet, and should be treated as disposable.
- **Key separation (operations):**
  - *Program upgrade / deploy key* — used for deployment; on devnet the keeper currently also pays fees from this wallet (see the honest gap below).
  - *Keeper / feed-authority key* — a hot devnet key whose program-level powers are `push_price` to its own feeds and permissionless cranking; compromising the *feed* role cannot move vault funds (see T5).
  - **Honest gap (devnet, today):** the keeper loads the deploy keypair as its payer, and that same wallet is the program upgrade authority — so on devnet the hot keeper key and the upgrade key are one key. That is acceptable for a devnet hackathon build with test assets, and it is **not** acceptable for mainnet: production key separation (offline/multisig upgrade key, dedicated low-balance keeper hot key, per-role keys) is a pre-mainnet requirement, audited in `fault-injection/CRED-AUDIT.md`.
  - *Market authority keys* — per-market creator keys; attested-mode resolution power is scoped to the markets that key created.
  - *pm-AMM creator/LP wallet* — separate from the above; earns the pm-AMM creator fee share.
  - *Test/bettor wallets* — disposable devnet wallets for traction and attack demos (the "attacker" in `guard-demo/` is our own labeled test wallet).
- **Storage:** operational keypairs live as local files with restrictive permissions (e.g. the keeper's burner is created `chmod 600`), never committed to the public repo, never embedded in the frontend. The demo's test-USDC mint key never ships in a web page; the team faucet server (`pmamm/faucet-server.cjs`) runs locally and is not publicly hosted, so demo burners fund SOL from public devnet faucets and cannot self-mint test-USDC.
- **Rotation:** feed authorities can be rotated by initializing a new feed under a new key and pointing new markets at it (existing markets keep their bound feed — rotation is forward-only, which is itself a safety property: a market's settlement source cannot be swapped mid-flight). Keeper keys are cheap to replace; the upgrade key is the one key whose compromise would be critical, which is why mainnet requires it offline behind multisig/timelock with a dedicated keeper hot key (roadmap; devnet overlap named above).

---

## 5. Fail-safe design (user safety)

PerpGuard is designed so that the failure mode is *refusal or delay*, not silent loss:

- **Devnet-only posture:** the program, keeper, demo, and all evidence in this repo target Solana devnet with test assets. The frontend hardcodes devnet RPC endpoints and labels itself "Devnet demo — test SOL only, no real funds." There is **no mainnet path in the UI**; going to mainnet would require a deliberate, explicit human decision (new deployment, audit gate, new frontend config) — it cannot happen by accident or by a user toggling a setting.
- **Read-only / simulation default:** the keeper's `read` mode performs no transactions; transaction paths simulate first so deterministic failures surface without burning fees; the demo's live metrics are read-only RPC reads, and when RPC is unreachable the UI shows a *labeled* snapshot instead of pretending to be live.
- **Fail-closed on stale oracle:** stale or insufficient price history reverts settlement and perp actions (G6/G9, `InsufficientPriceHistory`, `StaleFeed`). The system would rather leave a market unresolved than settle it on bad data. Claims on already-resolved markets and position closes are never blocked by the pause switch, so funds are not trapped by an emergency action.
- **Kill switch:** `set_paused` (market authority) blocks new bets and new perp positions on a market while keeping claims and closes live — an emergency brake that stops new risk without trapping existing funds. The keeper can simply be stopped (prints stop; settlement waits — fail-closed, see T2). A program-level halt beyond per-market pause would use the upgrade authority (devnet) — named honestly as a trusted operation.
- **Honest framing:** every surface (README, demo, submission) labels devnet assets as devnet assets, names the trusted components, and uses "guards reduce, not eliminate" language. Attack demos disclose that the attacker is our own test wallet and keep the failed first attempt in the evidence.

---

## 6. Responsible disclosure

Found a vulnerability in PerpGuard? Please report it privately first:

- **Email:** sssmus6@gmail.com
- **GitHub:** open a private security advisory on the PerpGuard Markets repository (Security → Advisories → "Report a vulnerability") — https://github.com/2t2ot/perpguard-markets

Please include: the affected component (program instruction / keeper / frontend), a reproduction (devnet transaction links are ideal), and the impact you believe it has. We will acknowledge, investigate, and credit reporters who want credit. Because the current deployment is devnet-only with test assets, please do not test against any mainnet system in PerpGuard's name — there isn't one. Good-faith research on the devnet program and this codebase is welcome.

**Out of scope:** the PREDICT pm-AMM program itself (report to its maintainers; we integrate it but do not control it), Pyth's feeds, and Solana devnet infrastructure.

---

*Last updated: Dec 8, 2026. Companion documents: `pyth-keeper/GUARDS.md` (guard table + live evidence), `guard-demo/GUARD-BLOCK-DEMO.md` (attack proofs), `pmamm/INTEGRATION-NOTES.md` (pm-AMM trust surface), `tests/sim.test.js` (invariant tests).*
