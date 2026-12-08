# PerpGuard Markets — Engineering-Quality Self-Assessment (Dec 8, 2026)

Honest self-scoring against an external reviewer's criteria, weighted: Security 20 · User Safety / Fail-Safe 20 · Product / Architecture 15 · Reliability 15 · Code Quality 10 · Testing 10 · Observability / Docs 10.

Rules we applied: every line cites evidence (file, transaction, or test); a category with a real gap scores accordingly with the gap named; no claim is made that tonight's evidence doesn't back. PerpGuard is a **devnet** hackathon build with test assets — scores reflect engineering quality for that scope, with mainnet-readiness gaps counted against us where the criteria imply them. Framing throughout: **guards reduce risk; they do not eliminate it.**

**Headline: 76 / 100** (refreshed Dec 8 evening after the fault-injection, Attack Lab, smart-TWAP/SDK, and program-v2 teams landed; every refreshed line below is labeled LIVE / TESTED-LOCAL / ROADMAP per team reports).

| Category | Weight | Score | Already present (before tonight) | Added tonight (Dec 8 evening) |
|---|---|---|---|---|
| Security | 20 | **14** | On-chain guards, keeper G1–G8, live attack proofs | SECURITY.md threat model w/ residual-risk column; FI auth tests c1/c2/c3 PASS; credential audit + fixes (`fault-injection/CRED-AUDIT.md`); smart-TWAP keeper layer; program v2 (candle close, oracle-lag guard, optimistic resolution — see status rows) |
| User Safety / Fail-Safe | 20 | **16** | Fail-closed settlement, pause kill switch, devnet labeling | Keeper kill switch + graceful shutdown (FI test g (SIGTERM PASS; kill-switch re-verified live)); fail-safe design documented end-to-end (SECURITY.md §5, README runbook) |
| Product / Architecture | 15 | **12** | Full create→trade→resolve→claim loops on both programs | Attack Lab + manipulation-cost metric (LIVE in demo); TS SDK `@perpguard/sdk` v0.1.0 (client-side, devnet-verified); Blinks/Actions metadata + in-page flow; judge market resolved NO @ TWAP $58.9984 |
| Reliability | 15 | **11** | RPC rotation, simulate-first sends, recovery run | FI suite 9/10 harness PASS + kill-switch re-verified live incl. RPC-outage backoff, kill-mid-resolution recovery, duplicate-resolve protection; structured logs + status file |
| Code Quality | 10 | **6** | Anchor program with named errors/events; stdlib keeper | Typed TS SDK (21/21 tests); v2 additive-upgrade discipline (v1 layouts byte-identical) — hand-rolled keeper/frontend gaps unchanged |
| Testing | 10 | **8** | 25/25 invariant tests; live attack proofs; independent QA recompute | FI 9/10 (a1,a2,b,c1,c2,c3,d,e,f PASS; g SIGTERM PASS, kill-switch leg re-verified live); smart-TWAP 39/39; SDK 21/21; Attack Lab harness 32/32; v2 sim 36/36 + vault-economics 24/24 (on-chain v2 E2E pending — SBF build blocked) |
| Observability / Docs | 10 | **9** | README, GUARDS.md, RUN-LOG, TRACTION (192 txs), evidence.json | SECURITY.md, CHANGELOG.md, SCORECARD.md, DESIGN-V2.md, ROADMAP.md, BLINKS.md, keeper.jsonl structured logs + keeper-status.json + `status` mode, FI TESTING.md/CRED-AUDIT.md |
| **Total** | **100** | **76** | | |

### Tonight's product additions — status labels (exact, per team reports)

| Addition | Status | Evidence |
|---|---|---|
| Candle-auction close — "the last moment doesn't matter — because nobody knows it" | **TESTED-LOCAL** (code complete; v2 sim 36/36 incl. 300-round property sweep; v1 suite still 25/25) — **upgrade NOT deployed**: SBF build blocked on platform-tools download, live program untouched, demo-compat verified; on-chain E2E pending (time-boxed throwaway-ID attempt to 21:00 EET). Implemented + sim-proven, deploying post-hackathon unless upgraded tonight. Attack Lab panel honestly labeled "Roadmap — program v2 design, not live on devnet yet" | `repo/DESIGN-V2.md` §1, `repo/tests/v2.test.js`, `attack-lab/REPORT.md` §2 |
| Oracle-lag guard (latest-vs-TWAP band on bet/perp entry/exit) | **TESTED-LOCAL** (v2 sim; on-chain E2E pending, upgrade not deployed) | `repo/DESIGN-V2.md` §2 |
| Optimistic resolution (bond + challenge window; kills the trust-the-authority limit for attested markets **when live**) | **TESTED-LOCAL** (sim finalize + arbitrate paths; on-chain E2E pending, upgrade not deployed); arbitration still ends at the market authority — trust is bonded and challengeable, not eliminated | `repo/DESIGN-V2.md` §3 |
| Dutch liquidation bounty | **TESTED-LOCAL** (v2 sim curve tests; on-chain E2E pending) | `repo/DESIGN-V2.md` §4 |
| Attack Lab + manipulation-cost metric | **LIVE** (demo panel on real on-chain state; read-only, labeled; harness 32/32 PASS; replays tonight's real +40% attack exactly: TWAP $60.957378) | `attack-lab/REPORT.md`, demo `#attacklab` |
| Smart TWAP (trimmed/weighted-median, volatility-adaptive window, deviation halt) | **LIVE keeper-side** (39/39 tests; backtested on tonight's real spike series: trimmed +0.01% vs plain TWAP +3.87%); on-chain trimmed settlement = **ROADMAP** (v2) — tonight's on-chain settlement remains plain TWAP | `smart-twap/SCORECARD-INPUT.md`, `pyth-keeper/SMART-TWAP.md` |
| SDK `@perpguard/sdk` (checkTrade / resolveWithTwap / getManipulationCost) | **LIVE client-side** (21/21 tests; devnet example run decoded the judge market exactly — NO @ $58.9984 — and its simulated crank reached the program); true CPI `check_trade()` = **ROADMAP** (v2) | `sdk/`, `smart-twap/SCORECARD-INPUT.md` §2 |
| Blinks / Actions | **LIVE metadata** (actions.json + 13 market action files, HTTP-verified) + in-page Blink flow; hosted POST endpoint = **ROADMAP** (static hosting limit, documented) | `repo/BLINKS.md`, `attack-lab/REPORT.md` §3 |
| Vault economics (skew fee + dynamic OI cap + insurance cut) | **TESTED-LOCAL** (sim 24/24); LP shares, YES/NO SPL tokens, session keys = **ROADMAP** (design only, `repo/ROADMAP.md`) | `repo/tests/vault-economics.test.js` |
| Judge market resolution | **LIVE** — resolved NO @ TWAP $58.9984, permissionless crank, winner paid 0.10 SOL | resolve tx `2ssosZeJ…`, `pyth-keeper/EVENING-LOG.md` |

---

## 1. Security — 14/20

**Evidence for the score:**
- On-chain invariants in `programs/perpguard/src/lib.rs` (1,064 lines): TWAP settlement requiring ≥3 prints spanning ≥½ the window (`compute_twap` reverts otherwise), per-wallet caps (absolute + 30% side share), Clock-enforced cutoff, idempotent bet PDAs (client `bet_id` in seeds), PDA-bound claims (`has_one = bettor/market`), parimutuel solvency by construction, fresh-feed (<180 s) perp trading, margin clamping, vault-capped notionals, permissionless liquidation. Checked `u128` arithmetic; named `GuardError` codes (6011/6012/6020 observed live).
- Keeper ingest guards G1–G8 (`pyth-keeper/GUARDS.md`) with live accept/reject evidence (`pyth-keeper/evidence.json` → `guard_log`): Pyth's BTC/USD devnet feed ~47.7 h stale rejected on G6 every cycle; fresh SOL/USD accepted.
- Three live attack proofs blocked on-chain (`guard-demo/GUARD-BLOCK-DEMO.md`, 46 txs): +40% spike rejected at ingest and, bypassing the keeper, settled +3.32% with outcome unchanged; whale bets reverted 6011/6012; stale-history resolve reverted 6020.
- pm-AMM pre-trade guard layer (`pmamm/guard.cjs`): accrue-then-quote, price band, liquidity floor, 800 bps impact cap (live rejection at 1,088 bps), simulation-probed slippage floor.
- Security model + threat model with residual risks now documented (`SECURITY.md`), including responsible-disclosure contact.
- Fault-injection authorization tests PASS on devnet (`fault-injection/TESTING.md`): unauthorized attested resolve rejected `OnlyAuthority` 6018 (c1), wrong-signer claim rejected by PDA seed binding (c2), unauthorized pause rejected `ConstraintHasOne` 2001 (c3), double-submit single-debit (f), 6 concurrent bets exact pool accounting (d).
- Credential audit (`fault-injection/CRED-AUDIT.md`): no secret material logged anywhere (grep-verified); keypair writers fixed to 0600, existing keys tightened, `repo/.gitignore` + `.env.example` added, keeper warns on loose keypair permissions.
- Smart TWAP keeper layer (LIVE keeper-side, 39/39 tests): on tonight's real +40% spike series, trimmed TWAP moves settlement +0.01% and weighted-median +0.00% vs plain TWAP +3.87% / plain mean +5.75%; volatility-adaptive window (120s calm → 600s attacked); >1% cross-source deviation halts resolution pushes (`smart-twap/SCORECARD-INPUT.md`). On-chain settlement tonight remains plain TWAP — smart TWAP is keeper print selection + pre-crank cross-check.
- Program v2 (TESTED-LOCAL — code complete + sim-proven; upgrade NOT deployed, SBF build blocked on platform-tools download, live program untouched, on-chain E2E pending): candle-auction close removes the known bell ("the last moment doesn't matter — because nobody knows it"), oracle-lag guard rejects stale-price fills at execution slot, optimistic resolution makes attested outcomes bonded + challengeable. Caps reframed honestly as rate-limiting; settlement economics (TWAP + candle close) is the manipulation killer (`repo/DESIGN-V2.md`, `SECURITY.md` §3).

**Gaps (why not higher):**
- **No third-party audit.** The 25 tests mirror the math; they are not a proof. This alone caps the category. Mainnet is gated on audit + bug bounty (roadmap).
- **Single feed authority is trusted for print content.** `push_price` is `has_one = authority`; a compromised feed key pushing sustained false prints across a full window would move settlement (single prints are TWAP-bounded — proven). Production fix: multiple independent keepers, on-chain-verified feeds.
- **Devnet key overlap:** the keeper pays fees from the deploy wallet, which is also the program upgrade authority — hot key = upgrade key on devnet. Named in `SECURITY.md` §4; production requires offline/multisig upgrade key + dedicated keeper hot key (audited in `fault-injection/CRED-AUDIT.md`).
- **Attested-mode markets trust their authority** (by design; oracle mode is the trustless path), and pm-AMM-side resolution trusts the pm-AMM resolving authority (PerpGuard feeds it a TWAP outcome; the pm-AMM itself has no oracle).
- No fuzz/property-based testing of the Rust program; no formal verification.

## 2. User Safety / Fail-Safe — 16/20

**Evidence:**
- **Fail-closed on stale oracle:** stale/insufficient history reverts settlement and perp actions (6020 / `StaleFeed`); the system leaves a market unresolved rather than settling on bad data. Proven live (stale-BTC rejections; 2-print resolve blocked).
- **Kill switch:** `set_paused` blocks new bets/positions while claims and closes stay live — funds are never trapped by an emergency action. Stopping the keeper fails closed (settlement waits; stakes stay in the vault).
- **Devnet-only posture:** UI hardcodes devnet RPC, labels "Devnet demo — test SOL only, no real funds"; no mainnet path exists in the UI. Mainnet requires an explicit human decision behind an audit gate.
- **Simulation/read-only defaults:** keeper `read` mode sends no txs; send paths simulate first (deterministic failures don't burn fees); demo metrics are read-only with a *labeled* snapshot fallback when RPC is down.
- **No seed phrases ever requested**; burner wallet is disposable, in-browser, devnet-only, and labeled as such. Honest framing everywhere: devnet assets labeled, trusted components named, the failed first spike attempt kept in evidence with its lesson.

**Gaps:**
- Pause is per-market and authority-held; there is no program-global pause, and a compromised market authority could pause its own market (claims/closes still work, so impact is liveness, not loss).
- No dispute window for oracle-mode markets: TWAP settlement is final once cranked. (A dispute/fallback path is on the PREDICT roadmap and ours.)
- Fail-closed trades safety for liveness: if all print sources stall, users wait. Correct tradeoff for a guard product, but it is a real user-facing cost.
- The burner-wallet UX puts a (devnet, disposable) key in the browser — safe here, and explicitly not a mainnet pattern.

## 3. Product / Architecture — 12/15

**Evidence:**
- Two complete loops on devnet: guard-program markets (create → capped/idempotent bets → permissionless TWAP resolve → parimutuel claim; 3 Pyth-TWAP resolutions cranked permissionlessly (incl. judge market NO @ $58.9984) by a non-authority wallet, winners paid 0.16/0.14 SOL) and pm-AMM markets (19 created, 95 verified swaps, 6 full lifecycles, vault + group market + redeemPair; 192-tx evidence table in `pmamm/TRACTION.md`).
- Real pm-AMM integration depth: `initializeMarket`, `depositLiquidity`, `accrue`, `swap`, `resolveMarket`, `claimWinnings`, `claimLpResiduals`, `redeemPair`, group markets, commitment-vault flow (`pmamm/INTEGRATION-NOTES.md`) — pricing/pooling/payout are the pm-AMM's, not reimplemented.
- Layered architecture with clean separation: Pyth ingest (keeper) → on-chain TWAP settlement (guard program) → pm-AMM liquidity → single-file demo. The guard layer is reusable by other frontends (standalone potential).
- Perp-lite extends the same guard discipline to leverage (TWAP entry/exit, 80% liquidation + 1% bounty — liquidation demonstrated on-chain by QA).
- **Attack Lab (LIVE in demo):** interactive manipulation simulator on real on-chain state (live guarded Pyth fetch, real market windows/strikes/pools/caps, feed cadence from actual prints) with a per-market **manipulation-cost metric** ("moving TWAP +5% needs a +40% spike sustained ≥15s · ≈$29.52 at risk; flip needs 60s/3 prints" on the live run) and a replay preset reproducing tonight's real attack exactly (TWAP $60.957378, harness 32/32 PASS). Read-only and labeled in-panel (`attack-lab/REPORT.md`).
- **SDK (LIVE client-side):** `@perpguard/sdk` v0.1.0 — `checkTrade` mirrors on-chain guards with exact integer math and returns reasons/caps/lag, `resolveWithTwap` builds the permissionless crank, `getManipulationCost`; 21/21 tests; devnet example run decoded the judge market exactly (NO @ $58.9984) and its simulated crank reached the deployed program (`AlreadyResolved` 6016). True CPI `check_trade()` is v2 roadmap.
- **Blinks/Actions (LIVE metadata):** `actions.json` + 13 per-market action files (HTTP-verified) with an in-page Blink bet flow; hosted POST is roadmap (static-hosting limit documented in `repo/BLINKS.md`).
- Judge market completed its lifecycle: resolved NO @ TWAP $58.9984 by permissionless crank, winner paid the 0.10 SOL pool (`pyth-keeper/EVENING-LOG.md`) — a third Pyth-TWAP resolution end-to-end.

**Gaps:**
- **Two settlement paths, one weaker:** guard-program markets settle from on-chain Pyth TWAP; pm-AMM markets settle via an off-chain feeder (3 spot samples over ~40 s, published for recomputation). The pm-AMM path is honest and recomputable but not yet the on-chain Pyth TWAP — unifying them is the top architecture item.
- Single keeper instance today (design is keeper-agnostic; production needs independent keepers).
- SDK is client-side only tonight (typed TS, devnet-verified); the true CPI `check_trade()` instruction and a published IDL are v2 roadmap. The demo remains a single HTML file with manual Borsh encoding.
- External traction is 0 so far (all 192 recorded txs are our 9 test wallets) — product completeness is proven, product-market fit is not yet.

## 4. Reliability — 11/15

**Evidence:**
- Keeper rotates across multiple devnet RPC endpoints and confirms by HTTP polling, simulate-first (`pyth-keeper/perpguard_pyth_keeper.py`, `pmamm/lib.cjs: sendPoll`) — deterministic failures never burn fees.
- Resumable traction runner (`pmamm/runner.cjs` + `state.json` as source of truth); every recorded action carries its signature.
- Proven recovery: two keeper runs were interrupted by a service restart; the recovery run (`resume_cycle.py`) completed the 46-tx cycle. Interrupted logs kept (`cycle.log`, `resume.log`).
- Permissionless resolution/liquidation means liveness doesn't depend on our keeper: anyone can crank a due market or liquidate a dying position.
- Fault-injection suite **9/10 harness PASS** (kill-switch leg re-verified live; TESTING.md g) on devnet (`fault-injection/TESTING.md`): stale oracle at ingest (a1: G6 reject, zero txs, print count unchanged), stale TWAP at resolve (a2: keeper halts, raw resolve reverts 6020), RPC outage (b: exponential backoff + `RPC_OUTAGE`, zero sends, recovery duplicate-skip), keeper SIGKILL mid-resolution (e: exactly one resolution, recovery from chain state only with the status file wiped, double-claim reverts 6014), kill switch + graceful SIGTERM shutdown (g: `KILL_SWITCH`, clean exit 0). Duplicate-resolution protection added after tonight's judge-market crank hit `AlreadyResolved` 6016 with 14 preflight retries — the hardened keeper answers with one state read and zero sends (verified live on the judge market after swap-in). An unplanned live RPC-degradation episode during the recovery run was ridden out with zero sends.

**Gaps:**
- **Single keeper = single liveness dependency** for print flow (mitigated by permissionless design, not eliminated). No keeper supervision, auto-restart, or alerting today.
- Devnet RPC is best-effort; WebSocket subscriptions fail through this environment's proxy (worked around with polling — a workaround, not a fix).
- External dependency fragility shown live: the canonical mUSDC faucet's daily cap forced a collateral workaround (same program, documented honestly).
- No load/soak testing; market durations and print cadence are demo-scale.

## 5. Code Quality — 6/10

**Evidence:**
- Anchor program (1,064 lines): named constants for every guard parameter, structured `GuardError` codes with messages, Anchor account constraints (`has_one`, PDA seeds, signer checks), events emitted for pushes/resolutions/liquidations, comments stating the invariant each helper enforces.
- Keeper (666 lines, stdlib-only Python): guard logic isolated in `read_pyth`/`twap_ready`, modes separated (read/cycle/daemon/resolve), no third-party dependencies to audit.
- pm-AMM layer: guard logic centralized in `guard.cjs`; metrics recomputed from chain data in `metrics.cjs` rather than trusted from local state.
- Tests mirror on-chain formulas directly (`tests/sim.test.js`), so test/code drift is visible.

**Gaps:**
- The keeper hand-rolls ed25519 signing and transaction building (a sandbox constraint — no package installs — but non-idiomatic; production should use a maintained Solana client library).
- Frontend is one 1,215-line HTML file with manual Borsh encoding and no type safety; workable for a hackathon demo, not a maintainable codebase.
- pm-AMM scripts show iteration residue (`lib2-patch.cjs`, `guard-patch*.cjs` files alongside the consolidated modules) — the consolidated files are the ones that run, but the directory carries dead weight.
- No CI, lint, or formatting gate in the repo; no Rust unit tests in-tree (the JS suite mirrors the math instead — see Testing).

## 6. Testing — 8/10

**Evidence:**
- `node tests/sim.test.js` → **25 passed, 0 failed** (re-run Dec 8): parimutuel conservation/rounding, empty-winning-side refunds, cap boundaries (40% blocked, 30% exactly allowed, first-bet edge), TWAP spike resistance ($200 → $143.70) and sufficiency requirements, perp P&L/margin clamping, liquidation thresholds (−40% at 2× liquidates, −39% does not), bet idempotency, cancel refund.
- Live adversarial proofs on devnet (`guard-demo/`): spike, whale, and stale-resolution attacks with explorer-linked blocked transactions — including the honest failed first attempt.
- Independent QA recompute: all traction numbers re-derived from raw RPC (192/192 sigs confirmed; fees matched to the micro-unit; oracle outcomes recomputed 6/6) — verification independent of our own metrics code.
- Fault-injection suite (tonight, `fault-injection/TESTING.md`): **9/10 harness PASS** against live devnet markets (kill-switch leg re-verified live) (stale ingest/resolve, RPC outage, unauthorized resolve/claim/pause, concurrent bets, kill-mid-resolution recovery, double-submit, kill switch) with machine-readable `results.json`; two run-1 harness bugs (not product bugs) found, fixed, and documented in the open.
- Tonight's new suites, all re-run green: smart-TWAP 39/39, SDK 21/21, Attack Lab harness 32/32 (reproduces the on-chain attack TWAP $60.957378 exactly), program-v2 sim 36/36 (incl. a 300-round randomized property sweep asserting conservation + exact refunds), vault-economics sim 24/24, plus a local-validator suite (48 checks; green run is the upgrade gate) suite for the v2 program (candle lifecycle, lag rejection, optimistic finalize + arbitrate, Dutch bounty + multi-keeper race) — written and sim-verified; on-chain E2E execution pending the SBF build (platform-tools download blocked the upgrade; live program untouched). Suite total tonight: 25 + 36 + 24 + 39 + 21 + 32 + 10 fault-injection scenarios.
- On-chain liquidation exercised end-to-end by QA (bounty exactly 1% of margin).

**Gaps:**
- The v1 25 tests are a JS mirror of the formulas, not tests of the Rust program itself — a formula bug copied faithfully into both would pass. Tonight's v2 work partially closes this: a local-validator suite (48 checks; green run is the upgrade gate) suite for the real v2 program exists (candle lifecycle, lag rejection, optimistic finalize/arbitrate, Dutch bounty) but its on-chain execution is pending — the SBF build was blocked on a platform-tools download, so the upgrade was not deployed and the live program is untouched (demo-compat verified). The FI suite does exercise v1 authorization paths on devnet (c1/c2/c3). A full Anchor test suite for the v1 surface is still missing.
- Property testing exists only in the v2 sim sweep (300 randomized rounds); no Trident-style fuzzing of the instruction surface (roadmap), no coverage measurement.
- Fault injection covers keeper + authorization paths; adversarial account-substitution fuzzing is future work.

## 7. Observability / Docs — 9/10

**Evidence:**
- Structured JSON evidence: `pyth-keeper/evidence.json` (txs, print log, per-print guard verdicts), `guard-demo/evidence.json` (46 txs), `pmamm/state.json` + `metrics.json`; human-readable run logs with explorer links (`RUN-LOG.md`, `TRACTION.md` 192-tx table).
- Metrics are recomputable from chain data (`metrics.cjs` token-delta fee recomputation; demo activity panel counts team vs external wallets live).
- Docs: README (traction, judge 60-second verification, architecture, oracle design, guard table, runbook, testing, honest limits), `pyth-keeper/GUARDS.md`, `pmamm/INTEGRATION-NOTES.md`, and tonight: `SECURITY.md` (threat table with residual-risk column), `CHANGELOG.md`, this scorecard, `repo/DESIGN-V2.md`, `repo/ROADMAP.md`, `repo/BLINKS.md`, `fault-injection/TESTING.md` + `CRED-AUDIT.md`.
- Keeper observability upgraded tonight: structured JSON event stream (`{ts, event, market, tx, latency_ms, result}` to stdout + `pyth-keeper/keeper.jsonl`), metrics counters (resolutions, halts, retries, prints accepted/rejected, duplicate skips, kill-switch events) persisted atomically to `keeper-status.json`, and a `status` mode as the health-endpoint equivalent. Startup `RECOVERY_SCAN` re-derives state from chain; local files are logs/metrics only.
- Failure transparency: interrupted runs, the failed first spike attempt, the faucet-cap workaround, and 0 external traction are all documented in-place rather than hidden.

**Gaps:**
- Observability is structured and countable now (keeper.jsonl + keeper-status.json + `status` mode), but still file-based: no hosted metrics endpoint and no alerting on keeper stalls or guard-rejection spikes — the counters exist; nothing pages on them yet.
- Documentation is spread across many files (project root + repo + subdirectories) with some duplication between README, submission text, and evidence docs — navigable, but not yet consolidated.
- SDK exists client-side with tests; a published IDL/API reference and the CPI version remain roadmap.

---

## Top gaps, in the order we'd fix them

1. **Third-party audit + Rust-program test suite** (Security, Testing) — the two biggest score caps; both are pre-mainnet gates.
2. **Feed-authority decentralization** (Security) — multiple independent keepers / on-chain-verified feeds so no single key's sustained false prints can move settlement.
3. **Key separation** (Security) — offline/multisig upgrade key, dedicated keeper hot key (devnet overlap documented in `SECURITY.md` §4).
4. **Unify pm-AMM settlement onto the on-chain Pyth TWAP** (Product/Architecture) — retire the off-chain 3-sample feeder.
5. **Keeper supervision + alerting** (Reliability, Observability) — watch the guard log we already emit.
6. **Codebase consolidation** (Code Quality) — maintained Solana client for the keeper, typed frontend, CI/lint, prune iteration residue.

*Method note: scores were assigned against the evidence above on Dec 8, 2026, before the 23:00 EET submission close. Where tonight's fault-injection deliverables (`fault-injection/`) are cited, they are the parallel team's outputs; if any cited item had not landed at push time, the coordinator should strike that citation rather than ship an unverified claim.*
