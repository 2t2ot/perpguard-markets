#!/usr/bin/env python3
"""Patch live page copy: v2 spike card + fresh PM_SNAP. Base = index.pre-v2spike-backup.html (exact live page)."""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path.home() / "workspace/hackathons/solana-perpguard"
IDX = ROOT / "repo/app/index.html"
SRC = ROOT / "repo/app/index.pre-v2spike-backup.html"
PM = ROOT / "pmamm"

html = SRC.read_text()
assert "pmMarketList" in html and "$67.66" in html, "source is not the live patched page"

# --- build v2 spike card from evidence + panel data (same values as DEMO-PANEL-DATA.json) ---
ev = json.loads((ROOT / "guard-demo/evidence.json").read_text())
sp = ev["proofs"]["spike"]; a1 = ev["proofs"].get("spike_attempt1") or {}
pd = json.loads((ROOT / "guard-demo/DEMO-PANEL-DATA.json").read_text())
sigs = {}
for it in pd.get("proofs") or []:
    if it.get("id") == "spike":
        for k, u in (it.get("txs") or {}).items():
            sigs[k] = u.split("/tx/")[1].split("?")[0]
def txlink(sig, label):
    return f'<a href="https://explorer.solana.com/tx/{sig}?cluster=devnet" target="_blank" rel="noopener">{label}</a>'
def addrlink(addr, label):
    return f'<a href="https://explorer.solana.com/address/{addr}?cluster=devnet" target="_blank" rel="noopener">{label}</a>'
dev = sp["g8_keeper_layer"]["deviation_pct"]
claim = sp["honest_bet"]["claim_delta_lamports_incl_fee"] / 1e9
a1line = (f'<br><span class="small">First attempt (honesty line): against a tighter 1.15× strike (${a1.get("strike","")}), '
          f'TWAP still cut the +40% spike to +15.3% (${a1.get("onchain_twap",0):.2f}) but crossed by $0.20 after early prints '
          f'aged out of the window — v2 fixed it with denser prints, a 1.20× strike and an immediate crank.</span>') if a1 else ""
card = (f'<div class="guard" style="border-color:#92400e">⛔ <b>+40% spike attack blocked — outcome unchanged (live)</b><br>'
        f'<span class="small">Attack: attacker bet YES, then a raw +40% spike print (<b>${sp["spike_price"]}</b>) was pushed at close '
        f'to drag settlement over the ${sp["strike"]} strike (1.20× the ${sp["fair_price_P"]:.2f} fair price). '
        f'Guard layer 1: the keeper\'s G8 spike check rejects this print at ingest — <b>{dev:.2f}% deviation vs a 5% limit</b>. '
        f'Guard layer 2 (proven here by bypassing the keeper with a raw authority push): on-chain TWAP settled at '
        f'<b>${sp["onchain_twap"]:.2f}</b>, just +{sp["twap_lift_vs_fair_pct"]:.1f}% off fair instead of +40%. '
        f'Outcome: <b>{sp["outcome_twap"]} — unchanged</b>; a single-print oracle would have settled '
        f'{sp["outcome_single_print_counterfactual"]} at ${sp["spike_price"]} and paid the attacker. '
        f'Result: the attacker\'s YES stake was lost to the NO side; the honest NO bettor claimed {claim:.3f} SOL.</span><br>'
        f'{txlink(sigs["spike_print"],"spike print tx ↗")} · {txlink(sigs["resolve"],"settlement tx ↗")} · '
        f'{txlink(sigs["honest_claim"],"honest claim tx ↗")} · {addrlink(sp["market_pda"],"demo market ↗")}{a1line}</div>')

# replace old spike card div (from its opening div to the next </div> closing the card)
pat = re.compile(r'<div class="guard" style="border-color:#92400e">⛔ <b>\+40% spike attack blunted by TWAP \(live\)</b>.*?</div>', re.S)
html2, n = pat.subn(card, html, count=1)
assert n == 1, "old spike card not found"
html = html2

# --- refresh embedded PM_SNAP (fresh devnet read) ---
node_snap = subprocess.run(["node", "-e", """
const {PublicKey}=require("@solana/web3.js"); const L=require("./lib.cjs"); const H=require("./browser-harness-lib.cjs");
(async()=>{ const infos=await L.conn.getMultipleAccountsInfo(H.OUR.map(a=>new PublicKey(a)));
 const rows=[]; infos.forEach((inf,i)=>{ if(!inf) return; const m=H.decodeMarket(inf.data); const q=H.quote(m);
  rows.push({addr:H.OUR[i],name:m.name,marketId:m.marketId.toString(),endTs:m.endTs,resolved:m.resolved,winningSide:m.winningSide,price:+q.price.toFixed(4),poolUsd:+q.poolUsd.toFixed(2),collateral:m.collateral.toBase58()}); });
 console.log(JSON.stringify({asOf:new Date().toISOString(),markets:rows})); })();
"""], cwd=PM, capture_output=True, text=True, timeout=120)
snap_line = [l for l in node_snap.stdout.splitlines() if l.startswith("{")]
assert snap_line, "snapshot failed: " + node_snap.stderr[-400:]
snap = json.loads(snap_line[-1])
html, n = re.subn(r'const PM_SNAP = \{.*?\};', 'const PM_SNAP = ' + json.dumps(snap) + ';', html, count=1, flags=re.S)
assert n == 1, "PM_SNAP not replaced"
print("snapshot markets:", len(snap["markets"]), "resolved:", sum(1 for m in snap["markets"] if m["resolved"]))

IDX.write_text(html)
print("patched:", len(html), "bytes")
for probe in ["$60.96", "40.25% deviation", "NO — unchanged", sigs["resolve"], "First attempt (honesty line)"]:
    assert probe in html, "missing: " + probe
assert "$67.66" not in html.split("First attempt")[0].split("ATTACK BLOCKED")[1] if "ATTACK BLOCKED" in html else True
print("v2 card verified in page")
