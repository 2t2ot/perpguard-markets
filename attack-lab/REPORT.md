# Attack Lab + Manipulation Cost + Blinks — report (Dec 8, 2026)

**Live:** https://2t2ot.github.io/perpguard-markets/app/index.html#attacklab — Pages verified Dec 8 ~19:2x EET (live page md5 `260d764fb4cdbf4e94f642c075aaaed7` = local build; actions.json + all 13/13 market metadata JSONs return valid JSON over HTTP). Push note: first Contents-API pass hit proxy timeouts/409s; retry pass confirmed every file live by md5 (last file commit 692d76c9400b).
**Backup:** repo/app/index.pre-attacklab-backup.html · **Patch:** attack-lab/patch-attacklab.py · **Math:** attack-lab/lab-math.js · **Harness:** attack-lab/harness.cjs (32/32 PASS)

## 1. Attack Lab (live in demo)
- Interactive simulator on real state: live Pyth SOL (guarded fetch), selected PerpGuard TWAP market's on-chain window/strike/pools/caps, feed cadence from actual on-chain prints (median gap; labeled 20s keeper-cadence fallback). Synthetic v2-shape market (strike 1.20× live Pyth) is the default so it always renders.
- Controls: spike size 5–100%, duration 0–window s (prints derived), attacker bet 0.01–2 SOL.
- Outputs: TWAP with/without spike (exact `compute_twap` time-weighting), lift %, outcome flip badge, single-print counterfactual, print-timeline chart (strike/TWAP lines), verdict card.
- Attacker models: (a) feed-manipulation — manipulation cost in prints×seconds + capital at risk, with honest layer labeling (G8 keeper rejects >5% prints at ingest; TWAP-layer cost = keeper bypassed, as in v2 proof); (b) whale — side-share vs 30% cap wall bar, blocked/allowed with on-chain error codes (6011/6012), max allowed bet, odds move; notes bets cannot move TWAP settlement.
- **Manipulation Cost metric** on Attack Lab + every PerpGuard oracle market card: "moving TWAP +5% needs a +40% spike sustained ≥15s (1 print @20s cadence) · ≈ $X at risk (max capped bet)". Flip cost computed per market.
- **Replay preset:** tonight's real v2 attack — 7 on-chain prints, $82.5973 spike, TWAP $60.96, NO unchanged, explorer receipts (spike/settle/claim/market).
- Read-only: no transactions sent; labeled in-panel.

## 2. Candle-close
- No live candle market exists (checked Dec 8: no program-v2/DESIGN.md, no candle market on-chain) → panel labeled **"Roadmap — program v2 design, not live on devnet yet"**, with commit–reveal timeline visual and the "last moment doesn't matter — because nobody knows it" narrative. Not claimed live.

## 3. Blinks / Actions
- `actions.json` live at site root + `app/actions.json`: `/market/*` → `/app/actions/market/*.json`.
- GET metadata: 13 static JSON files (one per open pm-AMM market), Actions-spec shaped (title/icon/description/links.actions with `amount` param + $5 fixed actions). Verified valid JSON locally and over HTTP after push.
- POST: cannot run on static hosting → in-page Blink flow (`?blink=1&market=…&side=…&amount=…` pre-fills a bet card; confirm runs the same guarded pm-AMM tx builder in-page). Hosted-POST roadmap + honest project-path discovery limitation in repo/BLINKS.md.

## 4. Harness (32/32 PASS)
- v2 replay reproduces on-chain TWAP $60.957378 exactly (lift +3.321%, NO; single-print YES).
- +40%/9s in 120s window → lift +3.00%, unchanged; 61s flips.
- Manipulation-cost monotonicity both directions; MC(+5%@40%) = 15s/1 print; flip(1.20×@40%) = 60s/3 prints.
- Whale cap matches on-chain proof: 33.3% blocked (6012), over-max blocked (6011), 25.9% allowed.
- No NaN across slider grid; headless page run: renders, replay shows $60.96/+3.32%, extreme sliders flip verdict with no NaN, market-card cost line, Blink prefill.

## 5. Video shot
- attack-lab/VIDEO-SHOT.md — 15s shot with exact live-run numbers (Pyth $59.0433 at capture): slider +40% → TWAP $60.81, outcome unchanged → manipulation cost $29.52 at risk / flip needs 60s → whale 33.3% BLOCKED. Frozen replay numbers included as fallback.

## Manipulation-cost example values (live run)
- Fair $59.04, strike $70.85, spike $82.66 → TWAP $60.81 (+3.00%), NO unchanged
- Move TWAP +5%: ≈ $29.52 at risk + 1 print over 15s · Flip: sustain +40% for 60s (3 prints)
- Whale 0.05 SOL into 0.1 SOL pool: 33.3% → BLOCKED, max allowed 0.02 SOL
