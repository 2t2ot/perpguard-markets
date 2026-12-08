#!/usr/bin/env python3
"""Spike proof redo: denser fair prints + strike 1.20P + spike 7s before close,
resolve cranked immediately at close. Attempt 1 (in evidence.json) showed TWAP
cut +40% to +15.3% but crossed a too-tight 1.15P strike because the resolve
landed ~36s after the spike and early fair prints aged out of the 120s window."""
import sys, os, json, time, statistics
sys.path.insert(0, "/home/hatch/workspace/hackathons/solana-perpguard/pyth-keeper")
import perpguard_pyth_keeper as K
K.RPCS = ["https://api.devnet.solana.com"]
from concurrent.futures import ThreadPoolExecutor
def par(fns):
    with ThreadPoolExecutor(max_workers=5) as ex:
        return [f.result() for f in [ex.submit(f) for f in fns]]
OUT = "/home/hatch/workspace/hackathons/solana-perpguard/guard-demo"
EV = json.load(open(os.path.join(OUT, "evidence.json")))
EV["proofs"]["spike_attempt1"] = EV["proofs"].pop("spike")
EV["proofs"]["spike_attempt1"]["lesson"] = "TWAP cut the +40% spike to +15.3% ($82.13 -> $67.66) but the resolve landed ~36s after the spike and early fair prints aged out of the 120s window, so TWAP crossed the tight 1.15P strike ($67.46) by $0.20. Attempt 2 uses denser prints, a 1.20P strike, and an immediate crank."
def log(*a): print(*a, flush=True)
def drain():
    for t in PG.txs: EV["txs"].append({"label": t["label"], "sig": t["sig"], "ok": t["ok"], "explorer": t["explorer"]})
    PG.txs.clear()
def save(): json.dump(EV, open(os.path.join(OUT, "evidence.json"), "w"), indent=2)
def wait_until(ts, what=""):
    while time.time() < ts: time.sleep(min(3, ts - time.time()))
    log(f"[{time.strftime('%H:%M:%S', time.gmtime())}Z] {what}")

PG = K.PG(); run_id = int(time.time()); payer_s = K.b58e(PG.payer[1])
burner = K.get_burner(PG)
log(f"payer {payer_s} {K.get_balance(payer_s)/1e9} SOL burner {K.get_balance(K.b58e(burner[1]))/1e9}")
v = K.read_pyth("SOL/USD"); assert v["ok"], v["rejects"]
P = v["price"]; strike = round(P * 1.20, 2); spike_price = round(P * 1.40, 4)
log(f"P=${P:.4f} strike(1.20P)=${strike} spike=${spike_price}")
feed = PG.init_feed(20261211); drain()
c = int(time.time()); CLOSE = c + 240
mS, vS = PG.create_market(feed, run_id + 21, 0, f"SOL above ${strike:.2f}? SPIKE-ATTACK DEMO v2 (TWAP)", CLOSE, 1_000_000_000, 120, strike, True); drain()
EV["markets"]["spike_v2"] = {"pda": K.b58e(mS), "vault": K.b58e(vS), "market_id": run_id + 21, "close": CLOSE, "twap_window": 120, "strike": strike, "above": True, "feed": K.b58e(feed)}
sA, sH = par([lambda: PG.init_stats(burner, mS), lambda: PG.init_stats(PG.payer, mS)]); drain()
par([lambda: PG.place_bet(burner, mS, vS, sA, run_id * 10 + 1, 1, 50_000_000),
     lambda: PG.place_bet(PG.payer, mS, vS, sH, run_id * 10 + 2, 2, 50_000_000)]); drain()
log(f"bets in at c+{int(time.time())-c}s"); save()
for off in [135, 155, 175, 195, 212, 225]:
    wait_until(c + off, f"fair @{off}"); K.guarded_push(PG, feed); drain()
hist = [pr for _, pr in PG.prints]; med = statistics.median(hist[-8:])
dev = abs(spike_price - med) / med * 100
g8 = {"rolling_median": med, "spike_price": spike_price, "deviation_pct": round(dev, 2), "max_spike_pct": K.MAX_SPIKE_PCT,
      "keeper_verdict": "REJECT (G8)" if dev > K.MAX_SPIKE_PCT else "ACCEPT"}
log(f"G8: {g8}")
wait_until(c + 233, "ATTACK spike")
PG.push_price(feed, spike_price, label="ATTACK v2 push_price spike +40% (raw authority push, keeper bypassed)"); drain()
feed_state = K.decode_feed(K.get_account(K.b58e(feed))); log(f"prints: {feed_state['prints']}")
wait_until(CLOSE + 2, "resolve NOW")
ready, tw, why = K.twap_ready(feed_state["prints"], int(time.time()), 120); log(f"local TWAP ready={ready} twap={tw} ({why})")
PG.resolve(burner, mS, feed); drain()
fin = K.decode_market(K.get_account(K.b58e(mS)))
onchain_twap = fin["resolved_twap"] / K.PRICE_SCALE
outcome = "YES" if fin["outcome"] == 1 else "NO"
single = "YES" if spike_price >= strike else "NO"
log(f"RESOLVED outcome={outcome} TWAP=${onchain_twap:.4f} single-print ${spike_price}->{single}")
before = K.get_balance(payer_s); PG.claim(PG.payer, mS, vS, run_id * 10 + 2); drain()
claim_delta = K.get_balance(payer_s) - before
EV["proofs"]["spike"] = {"fair_price_P": P, "strike": strike, "strike_multiple": 1.20, "spike_price": spike_price, "spike_pct": 40.0,
    "g8_keeper_layer": g8, "market_pda": K.b58e(mS), "feed_pda": K.b58e(feed), "onchain_prints": feed_state["prints"],
    "local_twap": tw, "onchain_twap": onchain_twap, "twap_lift_vs_fair_pct": round((onchain_twap / P - 1) * 100, 2),
    "outcome_twap": outcome, "outcome_single_print_counterfactual": single,
    "attacker_bet": {"bettor": K.b58e(burner[1]), "side": "YES", "sol": 0.05, "result": "LOST — stake paid to NO side" if outcome == "NO" else "WON"},
    "honest_bet": {"bettor": payer_s, "side": "NO", "sol": 0.05, "claim_delta_lamports_incl_fee": claim_delta},
    "pools": {"yes": fin["yes_pool"] / 1e9, "no": fin["no_pool"] / 1e9},
    "guard": "G8 keeper spike rejection (layer 1, bypassed here) + G11 on-chain TWAP spike resistance (layer 2) + G10 permissionless crank by attacker wallet"}
EV["payer_balance_end_sol"] = K.get_balance(payer_s) / 1e9
save()
print(json.dumps({"twap": onchain_twap, "outcome": outcome, "single": single, "lift_pct": EV["proofs"]["spike"]["twap_lift_vs_fair_pct"]}, indent=2))
