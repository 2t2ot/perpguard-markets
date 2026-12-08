# Video shot — "Attack blocked" (20s)

**Format:** screen capture, 16:9, static frames + hard cuts only (no zooms/crossfades). Dark UI. One continuous take with 4 hard cuts. All numbers on screen are live devnet values from `evidence.json`.

| Time | Shot | On-screen numbers (exact) |
|---|---|---|
| 0–4s | PerpGuard market card: "SOL above $70.80? SPIKE-ATTACK DEMO v2 (TWAP)" — YES pool 0.05 SOL (attacker), NO pool 0.05 SOL (honest). Price ticker steady ~$58.9. | `Fair $58.99 · Strike $70.80 (1.20×) · TWAP window 120s` |
| 4–8s | **ATTACK.** Red flash card: attacker injects spike print. Keeper banner slides in: G8 REJECT. | `Spike print $82.60 (+40%) · G8 deviation 40.25% > 5% limit → REJECTED` |
| 8–14s | "Keeper bypassed — on-chain TWAP decides." Print strip: 6 fair prints + 1 red spike print; TWAP line draws at $60.96, far under strike line $70.80. | `TWAP settles $60.96 (+3.32%) · Single-print venues: $82.60 → YES` |
| 14–17s | Resolve tx confirms. Outcome badge flips to **NO**. Attacker YES stake grays out → "paid to NO side". | `Outcome: NO — unchanged · Attacker stake lost` |
| 17–20s | Explorer proof card: resolve tx + spike tx QR/links; three guard chips light up (G8 · TWAP · caps 6011/6012/6020). End card: "PerpGuard — the market that can't be spiked." | `devnet · program t7PY3LsL… · 46 txs in evidence.json` |

**Voiceover (optional, ~45 words):** "The attacker spikes the oracle forty percent in the last second. Our keeper rejects it — and even if it got through, the TWAP settles at sixty ninety-six, not eighty-two sixty. Outcome unchanged. The attacker's stake pays the honest side."

**Honesty caption (small, bottom, 8–14s):** "Attacker = our own devnet wallet; spike pushed raw past the keeper to prove the on-chain layer. Attempt 1 (tighter strike) flipped by $0.20 — see GUARD-BLOCK-DEMO.md."
