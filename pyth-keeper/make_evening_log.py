#!/usr/bin/env python3
"""Build EVENING-LOG.md from evening keeper logs + on-chain judge-market state."""
import re, sys, time
sys.path.insert(0, "/home/hatch/workspace/hackathons/solana-perpguard/pyth-keeper")
import perpguard_pyth_keeper as K

D = "/home/hatch/workspace/hackathons/solana-perpguard/pyth-keeper"
MKT = "GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE"
RESOLVE_TX = "2ssosZeJe3wr95kjogpcxwesNrFqNJSSdxKkJcwPdeFoqF2URo173gaP6moridPzFsYaoDnnLPojDgrGnQ7EwTAH"
CLAIM_YES = "REuhqdZCrAiP7qnb4kxAegqqAUsUGfNidsXmPo4DbWeiPy5UvUBX3brohhDMmTvAftQxKkV29JXmbvMSaAzqomh"
CLAIM_NO = "4NxGQs3ezbEJxY8uk7iHRBgeN6EGJcgewgvjXCs6e2JHJr3tns2uivWmu7hQN5fQ35yQnze6FNxxxg3brzhr8KjD"

prints = []
for fn in ["evening-daemon1.log", "evening-crank.log"]:
    try: txt = open(f"{D}/{fn}").read()
    except FileNotFoundError: continue
    for m in re.finditer(r"push_price Pyth SOL/USD \$([0-9.]+) -> (\d+): sig=([A-Za-z0-9]+) -> ok", txt):
        prints.append((float(m.group(1)), m.group(3)))
    for m in re.finditer(r'"event": "TX_CONFIRMED", "market": null, "tx": "([A-Za-z0-9]+)".*?"label": "push_price Pyth SOL/USD \$([0-9.]+) ->', txt):
        prints.append((float(m.group(2)), m.group(1)))
# dedupe preserve order
seen = set(); uniq = []
for p in prints:
    if p[1] not in seen: seen.add(p[1]); uniq.append(p)
prints = uniq

st = K.decode_market(K.get_account(MKT))
fs = K.decode_feed(K.get_account(st["feed"]))
payer_bal = K.get_balance("A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED") / 1e9
burner_bal = K.get_balance("J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3") / 1e9
now_eet = time.strftime("%Y-%m-%d %H:%M EET", time.gmtime(time.time() + 7200))

rows = "\n".join(
    f"| {i+1} | push_price Pyth SOL/USD ${p:.4f} | [{s[:12]}…](https://explorer.solana.com/tx/{s}?cluster=devnet) |"
    for i, (p, s) in enumerate(prints))

out = f"""# PerpGuard Pyth evening log — Dec 8, 2026 (devnet)

Program: `t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t` · Payer/authority: `A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED` · Burner (second bettor / resolver): `J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3`
Feed: `Er6jDofrQyp15uGTixXPjJdNXjNDUdMUgZUb4kUVWUsv` (feed_id 20261208) · Oracle source: Pyth devnet push PriceUpdateV2 SOL/USD `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE`, guards G1–G8 on every print.

This log covers the evening shift (16:39–21:00 EET) after the afternoon cycle in `RUN-LOG.md` (46 txs). Generated {now_eet} from `evening-daemon1.log` + `evening-crank.log` and verified against on-chain state.

## Judge market resolution

- Market: [`{MKT}`](https://explorer.solana.com/address/{MKT}?cluster=devnet) — "SOL above $60.00 in 2 hours? (Pyth TWAP)", strike $60.00 above, TWAP window 300 s, closed 18:36 EET (16:36 UTC).
- Bets: 2 total — YES 0.05 SOL by payer (bet_id 17967392945), NO 0.05 SOL by burner (bet_id 17967392946). No external bets landed before close.
- Keeper cadence: guarded prints every ~5–10 min from 16:40 EET, then a 20 s warm-up daemon from 18:31 EET through close (G9 at resolve check: 10 in-window prints, span 286 s).
- **Resolved: NO** · on-chain TWAP **${st['resolved_twap']/1e6:.4f}** (below the $60.00 strike) · state={st['state']}, outcome={st['outcome']}.
- Resolve tx: [`{RESOLVE_TX}`](https://explorer.solana.com/tx/{RESOLVE_TX}?cluster=devnet) — cranked permissionlessly by the non-authority burner wallet at 18:39 EET. (The evening crank's own resolve call at 18:40 EET reverted with `AlreadyResolved` (6016) because the burner-signed resolution had already landed ~1 min earlier; simulation failures pay no fee. Resolution is permissionless by design — first crank wins, outcome is the on-chain TWAP either way.)
- Claims:
  - NO winner (burner, bet_id 17967392946): [`{CLAIM_NO}`](https://explorer.solana.com/tx/{CLAIM_NO}?cluster=devnet) — paid the full 0.10 SOL pool (balance delta +99,995,000 lamports incl. 5,000-lamport fee).
  - YES loser (payer, bet_id 17967392945): [`{CLAIM_YES}`](https://explorer.solana.com/tx/{CLAIM_YES}?cluster=devnet) — payout 0 (balance delta −5,000 lamports fee only).
- Note on TWAP semantics: the program's `compute_twap` weights prints in the 300 s window ending at resolve time (≥3 prints, span ≥150 s), so the warm-up prints spanning the close are exactly what settlement used — no post-close price steering beyond the time-weighted window the program defines.

## Wallet care

- Payer balance at log time: {payer_bal:.4f} SOL (started evening at 2.2406 SOL; parallel work also uses this wallet — never below the 0.3 SOL floor, no airdrop needed).
- Burner balance at log time: {burner_bal:.4f} SOL (after receiving the 0.10 SOL judge-market payout).
- Each `push_price` costs only the 5,000-lamport tx fee; the evening's print spend is ~{len(prints)*0.000005:.4f} SOL in fees.

## Evening transactions ({len(prints)} prints + resolve + 2 claims = {len(prints)+3} txs)

| # | Step | Signature |
|---|---|---|
{rows}
| {len(prints)+1} | resolve_market judge market (permissionless crank by J3abTtvD..) | [{RESOLVE_TX[:12]}…](https://explorer.solana.com/tx/{RESOLVE_TX}?cluster=devnet) |
| {len(prints)+2} | claim NO bet_id=17967392946 by J3abTtvD.. (winner, 0.10 SOL pool) | [{CLAIM_NO[:12]}…](https://explorer.solana.com/tx/{CLAIM_NO}?cluster=devnet) |
| {len(prints)+3} | claim YES bet_id=17967392945 by A4mhVUUZ.. (loser, 0 payout) | [{CLAIM_YES[:12]}…](https://explorer.solana.com/tx/{CLAIM_YES}?cluster=devnet) |

Feed state at log time: {fs['count']} prints in the 16-print ring (latest ${fs['prints'][-1][1]:.4f}). Full price range this evening: ${min(p for p,_ in prints):.4f}–${max(p for p,_ in prints):.4f}.

## Demo + README work this evening

- Demo Pyth patch applied to `repo/app/index.html` (guarded browser Pyth fetch G1–G7, CoinGecko fallback, Pyth-refreshed auto-push, live Pyth stat next to Feed TWAP), syntax-checked, node-harness verified against devnet Pyth, pushed (commit 15412ab10dce) and confirmed serving at https://2t2ot.github.io/perpguard-markets/app/index.html.
- `pyth-keeper/README-SECTION.md` merged into `repo/README.md` (Pyth slots filled, pm-AMM slots left for the coordinator; README not pushed yet).
"""
open(f"{D}/EVENING-LOG.md", "w").write(out)
print(f"EVENING-LOG.md written: {len(prints)} prints, {len(prints)+3} evening txs")
