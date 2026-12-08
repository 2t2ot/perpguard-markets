#!/usr/bin/env python3
"""Build RUN-LOG.md from evidence.json (run after the cycle completes)."""
import json, os, time
D = os.path.dirname(os.path.abspath(__file__))
ev = json.load(open(os.path.join(D, "evidence.json")))
L = []
L.append("# PerpGuard Pyth cycle — run log (Dec 8, 2026, devnet)\n")
L.append(f"Program: `{ev['program']}` · Payer/authority: `{ev['payer']}` · Second bettor/resolver (burner): `{ev['burner']}`\n")
L.append("Oracle source: Pyth devnet push `PriceUpdateV2` accounts read directly from RPC (Hermes needs an API key). "
         "Guards G1–G8 applied to every print (see GUARDS.md); settlement by on-chain TWAP; resolution cranked by the non-authority burner wallet.\n")
L.append("## Feed\n")
L.append(f"- Feed PDA: `{ev['feed']['pda']}` (feed_id {ev['feed']['feed_id']})")
L.append(f"- Source: {ev['feed']['pyth_source']}")
L.append(f"- On-chain prints at end of run: {len(ev['feed']['onchain_prints'])}")
for ts, pr in ev['feed']['onchain_prints']:
    L.append(f"  - {time.strftime('%H:%M:%S UTC', time.gmtime(ts))}  ${pr:.4f}")
L.append("\n## Guard decisions (excerpt)\n")
rej = [g for g in ev['guard_log'] if not g['ok']]
acc = [g for g in ev['guard_log'] if g['ok']]
L.append(f"- Accepted prints pushed: {len(acc)} · Rejected reads: {len(rej)}")
for g in rej[:12]:
    L.append(f"  - REJECT {g['feed']} @ {time.strftime('%H:%M:%S UTC', time.gmtime(g['ts']))}: {'; '.join(g['rejects'])}")
for g in acc[:5]:
    cb = f" conf {g['conf_bps']}bps" if g.get('conf_bps') is not None else ""
    L.append(f"  - ACCEPT {g['feed']} ${g.get('price', 0):.4f} age {g.get('age_secs')}s{cb}")
L.append("\n## Markets\n")
for tag, m in ev['markets'].items():
    r = ev['resolutions'].get(tag, {})
    L.append(f"### Market {tag} — {m.get('question','')}")
    L.append(f"- PDA: `{m['pda']}` · strike ${m['strike']:.2f} {'above' if m['above'] else 'below'} · TWAP window {m['twap_window']}s · close {time.strftime('%H:%M:%S UTC', time.gmtime(m['close']))}")
    L.append(f"- Explorer: https://explorer.solana.com/address/{m['pda']}?cluster=devnet")
    for b in m['bets']:
        L.append(f"  - Bet {b['side']} {b['sol']} SOL by `{b['bettor'][:8]}..` (bet_id {b['bet_id']})" + (f" → claim delta {b['claim_delta_lamports_incl_fee']} lamports (incl. tx fee)" if 'claim_delta_lamports_incl_fee' in b else ""))
    if r:
        L.append(f"- **Resolved: {r['outcome']}** · on-chain TWAP ${r['resolved_twap']:.4f} (keeper local TWAP ${r['local_twap']:.4f}) · pools YES {r['yes_pool_sol']} / NO {r['no_pool_sol']} SOL · {r['total_bets']} bets")
L.append("\n## Perp-lite\n")
p = ev['perp']
L.append(f"- Market PDA: `{p['pda']}` · long 2× opened at local TWAP ${p.get('entry_twap_local', 0):.4f}, closed after ~80 s; payer balance delta on close: {p.get('payer_balance_delta_close_lamports')} lamports (margin ± PnL − fee)")
L.append("\n## Judge market (live)\n")
j = ev['judge_market']
L.append(f"- PDA: `{j['pda']}` · SOL above ${j['strike']:.2f} · closes {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime(j['close']))} · TWAP window {j['twap_window']}s · real bets both sides")
L.append(f"- Demo: load this market address in the app and bet. To resolve after close: `{j['resolve_cmd']}`")
L.append("\n## Transactions\n")
L.append("| # | Step | Signature |")
L.append("|---|---|---|")
n = 0
for t in ev.get('prior_txs_from_interrupted_runs', []):
    n += 1
    L.append(f"| {n} | {t['label']} | [{t['sig'][:16]}…](https://explorer.solana.com/tx/{t['sig']}?cluster=devnet) |")
for t in ev['txs']:
    n += 1
    link = f"[{t['sig'][:16]}…]({t['explorer']})" if t.get('explorer') else t['sig']
    L.append(f"| {n} | {t['label']} | {link} |")
L.append(f"\nTotal confirmed txs in this evidence: {n} (resume run ok: {ev.get('tx_count_ok_resume')}). "
         "Two earlier cycle attempts were interrupted (process kill / service restart) before completing; their confirmed txs are listed first and their logs are kept (`cycle.log`, `cycle2.log`). No tx is claimed without a signature above.")
open(os.path.join(D, "RUN-LOG.md"), "w").write("\n".join(L) + "\n")
print("RUN-LOG.md written")
