# Attack Lab — 15s video shot (v2 demo centerpiece)

Live: https://2t2ot.github.io/perpguard-markets/app/index.html#attacklab
Numbers below are from a live run on Dec 8, 2026 ~19:0x EET (Pyth SOL $59.0433, age 12s at capture).
If the live Pyth price has moved at shoot time, the on-screen numbers will differ slightly —
the relationships (lift ≈ +3%, outcome unchanged, flip needs 60s) hold. The Replay preset
numbers are frozen on-chain facts and never move.

## Shot script (15 seconds)

| t | Action | On screen |
|---|---|---|
| 0:00–0:03 | Scroll to **ATTACK LAB**, click **"▶ Replay tonight's real attack"** | State line: "REPLAY: tonight's real v2 attack — 7 on-chain prints, spike $82.5973… strike $70.80" |
| 0:03–0:08 | Hold on the stat grid + chart | Fair **$59.00** · Spike print **$82.60** · TWAP without **$59.00** · TWAP with spike **$60.96** · Lift **+3.32% (spike was +40%)** · Outcome **NO — unchanged** · Single-print oracle: **YES — TWAP saved the market** |
| 0:08–0:11 | Drag **Spike duration** slider 9s → 60s (leaves replay, attacks live state) | TWAP climbs toward the strike; verdict flips to "Outcome flips at these settings" only after ~60s of sustained spike |
| 0:11–0:15 | Point at **Manipulation cost** + whale bar | "Cost to move TWAP by +5% ≈ $29.52 at risk + 1 print sustained over 15s · Cost to flip: sustain +40% for 60s (3 prints)" · whale bar: bet 0.05 SOL → **33.3% share, BLOCKED** at the 30% cap wall |

## Exact numbers (live run, synthetic v2-shape market at live Pyth)

- Fair (live Pyth SOL/USD): **$59.04** · Strike (1.20×): **$70.85** · Spike print (+40%): **$82.66**
- Spike held 9s → TWAP **$59.04 → $60.81**, lift **+3.00%**, outcome **NO — unchanged**; single-print oracle would settle **YES**
- Manipulation cost (+5% TWAP): **≈ $29.52 at risk** (max capped bet 0.5 SOL) + **1 print sustained over 15s**
- Flip cost: TWAP must move +20.0% → sustain +40% for **60s (3 prints)** — half the window, and the keeper G8 layer rejects the first print
- Whale: 0.05 SOL into a 0.1 SOL YES pool → **33.3% share → BLOCKED** (30% cap wall); max allowed 0.02 SOL (absolute cap)
- Attacker capital at risk in the shot: 0.05 SOL ≈ **$2.95** — lost to the honest side when TWAP holds

## Frozen replay numbers (on-chain, use if live RPC is slow at shoot time)

- 7 prints, spike **$82.5973** at 1796746928, resolve 1796746937 → TWAP **$60.957378** (+3.32% vs fair $59.00), outcome **NO**
- Receipts: spike print `4c2Bs8UGGtTKbQys2puzckpkoCWhmwNgYyaLcZ4KoyZCWuTDcJ33Rn31VJcRQM9rJuUUJMt256jjzQBWbkmuUvHw` · settlement `3G6hjSVLJ2mdNnZwAJJCXHBEvKfbarkhrh1PHBtZzojcshV8s4xfFnZPnpevitovMAfpzoSA4xaR1SQ318cU3QrQ` · honest claim `2g8ZEHX9Z1aLXBFbcoSYM7rBgDTkFBS89dohJghwc1yYY87e7ZcT6VbjK2hWJ2hwyQeXw4zRNp6KZcU7KX7kLMiB`

## Voiceover line (suggested)

"We attacked our own market with a 40% price spike. Settlement moved three percent. The outcome didn't change — and the lab prices exactly what a real flip would cost: hold that spike for sixty seconds, in public, with your bet on the table."
