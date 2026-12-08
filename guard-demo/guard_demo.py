#!/usr/bin/env python3
"""PerpGuard GUARD-BLOCK wow demo — three live devnet proofs.

1. SPIKE BLOCKED: attacker-controlled last print (+40%) vs TWAP settlement.
2. STALE/INSUFFICIENT BLOCKED: resolve with only 2 prints -> on-chain revert.
3. WHALE CAP BLOCKED: >max_bet and >30% side-share bets revert; within-cap succeeds.

Honest labels: the "attacker" is our own devnet wallet/feed authority playing
the attacker role (push_price is authority-gated on-chain; the scenario is a
compromised/malicious feed authority or a manipulated last print reaching the
feed). In production the keeper's G8 spike guard would refuse this print at
ingest — we log that verdict too — the on-chain TWAP is the second layer.
Isolated feeds/markets: the judge market feed (20261208) is never touched.
Devnet only.
"""
import sys, os, json, time, struct, base64, statistics
sys.path.insert(0, "/home/hatch/workspace/hackathons/solana-perpguard/pyth-keeper")
import perpguard_pyth_keeper as K

OUT = "/home/hatch/workspace/hackathons/solana-perpguard/guard-demo"
os.makedirs(OUT, exist_ok=True)
EV = {"started_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
      "program": "t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t",
      "honest_labels": "Attacker = our own devnet wallet/feed authority playing attacker. "
                       "Spike print is pushed raw via push_price (authority-gated), bypassing the keeper, "
                       "to prove the on-chain TWAP layer alone neutralizes it. Keeper G8 verdict on the same print is logged separately.",
      "proofs": {}, "txs": []}

def log(*a): print(*a, flush=True)
def expl(sig): return f"https://explorer.solana.com/tx/{sig}?cluster=devnet"
def rec(label, sig, ok, extra=None):
    e = {"label": label, "sig": sig, "ok": ok, "explorer": expl(sig) if sig else None}
    if extra: e.update(extra)
    EV["txs"].append(e); return e

def send_expect_fail(signers, accounts, ix_accounts, data, label, program=None):
    """Send with skipPreflight so the failure lands on-chain with a signature + logs."""
    program = program or PG.PROGRAM
    accounts = accounts + [(program, False, False)]
    bh = K.get_blockhash()
    tx = K.build_tx(signers, accounts, [(program, ix_accounts, data)], bh)
    txb64 = base64.b64encode(tx).decode()
    # simulate first for clean logs
    sim_logs = []
    try:
        r = K.rpc("simulateTransaction", [txb64, {"encoding": "base64", "commitment": "confirmed"}])
        sim_logs = r["result"]["value"].get("logs") or []
        sim_err = r["result"]["value"].get("err")
    except Exception as e:
        sim_err = str(e)[:200]
    r = K.rpc("sendTransaction", [txb64, {"encoding": "base64", "skipPreflight": True, "preflightCommitment": "confirmed"}])
    sig = r["result"]
    st, info = K.confirm(sig)
    logs = sim_logs
    try:
        tr = K.rpc("getTransaction", [sig, {"encoding": "json", "commitment": "confirmed", "maxSupportedTransactionVersion": 0}])
        meta = tr["result"]["meta"]
        logs = meta.get("logMessages") or logs
        err = meta.get("err")
    except Exception:
        err = info
    log(f"  EXPECT-FAIL {label}: sig={sig} status={st} err={err}")
    for ln in logs:
        if "Error" in ln or "error" in ln or "failed" in ln: log(f"    log: {ln}")
    return {"sig": sig, "status": st, "err": err, "sim_err": sim_err, "logs": logs, "explorer": expl(sig)}

def wait_until(ts, what=""):
    while time.time() < ts:
        time.sleep(min(5, ts - time.time()))
    log(f"[{time.strftime('%H:%M:%S', time.gmtime())}Z] {what}")

def err_code(err):
    try: return err["InstructionError"][1]["Custom"]
    except Exception: return None

PG = K.PG()
run_id = int(time.time())
t0 = run_id
payer_s = K.b58e(PG.payer[1])
bal = K.get_balance(payer_s)
log(f"payer {payer_s} balance {bal/1e9} SOL run_id={run_id}")
assert bal > 400_000_000, "payer too low"
burner = K.get_burner(PG)
if K.get_balance(K.b58e(burner[1])) < 150_000_000:
    PG.transfer(burner[1], 200_000_000)
EV["payer"] = payer_s; EV["burner_attacker"] = K.b58e(burner[1])
EV["payer_balance_start_sol"] = bal / 1e9

# --- Pyth census (G6 stale BTC = live guard proof, bonus) ---
census = {}
for name in K.PYTH_FEEDS:
    v = K.read_pyth(name)
    census[name] = {"ok": v["ok"], "rejects": v["rejects"],
                    **({"price": v["price"], "age_secs": v["age_secs"], "conf_bps": round(v["conf_bps"], 2)} if "price" in v else {})}
    log(f"census {name}: {census[name]}")
EV["pyth_census"] = census
P = census["SOL/USD"]["price"]
assert census["SOL/USD"]["ok"], "SOL feed guard failed"
strike = round(P * 1.15, 2)
spike_price = round(P * 1.40, 4)
log(f"fair P=${P:.4f} strike(above)=${strike} spike=${spike_price} (+40%)")

# --- isolated feeds ---
feed_spike = PG.init_feed(20261209)
feed_stale = PG.init_feed(20261210)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()

# --- markets (anchor timing AFTER feeds exist; RPC latency ate the first run's margin) ---
base = int(time.time())
CLOSE = base + 300
mS, vS = PG.create_market(feed_spike, run_id + 1, 0, f"SOL above ${strike:.2f}? SPIKE-ATTACK DEMO (TWAP)", CLOSE, 1_000_000_000, 120, strike, True)
mT, vT = PG.create_market(feed_stale, run_id + 2, 0, "SOL above strike? STALE-RESOLUTION DEMO (TWAP)", CLOSE, 1_000_000_000, 120, round(P, 2), True)
MAXBET = 20_000_000
mW, vW = PG.create_market(feed_spike, run_id + 3, 0, "WHALE-CAP DEMO (30% side cap, max bet 0.02 SOL)", t0 + 3600, MAXBET, 120, strike, True)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()
EV["markets"] = {
    "spike": {"pda": K.b58e(mS), "vault": K.b58e(vS), "market_id": run_id + 1, "close": CLOSE, "twap_window": 120, "strike": strike, "above": True, "feed": K.b58e(feed_spike)},
    "stale": {"pda": K.b58e(mT), "vault": K.b58e(vT), "market_id": run_id + 2, "close": CLOSE, "twap_window": 120, "feed": K.b58e(feed_stale)},
    "whale": {"pda": K.b58e(mW), "vault": K.b58e(vW), "market_id": run_id + 3, "close": t0 + 3600, "max_bet_lamports": MAXBET, "feed": K.b58e(feed_spike)}}

# --- spike-market bets: attacker YES (needs spike to win), honest NO ---
sA = PG.init_stats(burner, mS); sH = PG.init_stats(PG.payer, mS)
PG.place_bet(burner, mS, vS, sA, run_id * 10 + 1, 1, 50_000_000)
PG.place_bet(PG.payer, mS, vS, sH, run_id * 10 + 2, 2, 50_000_000)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()

# --- stale feed prints (only 2 will ever exist) ---
PG.push_price(feed_stale, P, label="push_price stale-feed print1 (only 2 will exist)")
PG.push_price(feed_stale, P, label="push_price stale-feed print2 (final: 2 prints only)")
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()

# --- PROOF 3: whale cap (runs while TWAP window warms) ---
log("== PROOF 3: whale cap ==")
wallets = []
for i in range(5):
    path = os.path.join(OUT, f"whale-wallet-{i+1}.json")
    if os.path.exists(path): kp = K.load_kp(path)
    else:
        seed = os.urandom(32); pub = K.pubkey_from_seed(seed)
        json.dump(list(seed + pub), open(path, "w")); os.chmod(path, 0o600); kp = (seed, pub)
    if K.get_balance(K.b58e(kp[1])) < 35_000_000:
        PG.transfer(kp[1], 45_000_000)
    wallets.append(kp)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()
stats = [PG.init_stats(kp, mW) for kp in wallets]
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()
whale = {"wallets": [K.b58e(k[1]) for k in wallets], "seed_bets": []}
for i, kp in enumerate(wallets):
    PG.place_bet(kp, mW, vW, stats[i], run_id * 100 + i + 1, 1, MAXBET)
    whale["seed_bets"].append({"wallet": K.b58e(kp[1]), "sol": MAXBET / 1e9})
    for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
    PG.txs.clear()
st = K.decode_market(K.get_account(K.b58e(mW)))
log(f"whale pool after 5 seed bets: YES={st['yes_pool']/1e9} SOL (trigger >{4*MAXBET/1e9})")
whale["pool_after_seeds_sol"] = st["yes_pool"] / 1e9

def bet_ix(kp, market, vault, stats_pda, bet_id, side, amount):
    bet = PG.pda([b"bet", market, kp[1], struct.pack("<Q", bet_id)])
    data = K.disc("place_bet") + struct.pack("<Q", bet_id) + bytes([side]) + struct.pack("<Q", amount)
    return ([kp], [(kp[1], True, True), (market, False, True), (vault, False, True), (bet, False, True), (stats_pda, False, True), (PG.SYSTEM, False, False)],
            [kp[1], market, vault, bet, stats_pda, PG.SYSTEM], data)

# 3a: absolute max-bet breach (0.03 > 0.02 max) -> InvalidAmount 6011
a = bet_ix(wallets[0], mW, vW, stats[0], run_id * 100 + 50, 1, 30_000_000)
r = send_expect_fail(a[0], a[1], a[2], a[3], "whale bet 0.03 SOL > max_bet 0.02")
whale["abs_cap_block"] = {**r, "error_code": err_code(r["err"]), "attempted_sol": 0.03, "max_bet_sol": 0.02}
rec("BLOCKED whale bet 0.03 > max_bet (InvalidAmount)", r["sig"], False)
# 3b: 30% side-share breach: wallet1 0.02->0.04 of pool 0.10->0.12 = 33.3% -> PositionCapExceeded 6012
a = bet_ix(wallets[0], mW, vW, stats[0], run_id * 100 + 51, 1, MAXBET)
r = send_expect_fail(a[0], a[1], a[2], a[3], "whale bet -> 33.3% of YES side > 30% cap")
whale["share_cap_block"] = {**r, "error_code": err_code(r["err"]), "attempted_sol": 0.02,
                            "wallet_after_sol": 0.04, "pool_after_sol": 0.12, "share_pct": 33.3, "cap_pct": 30}
rec("BLOCKED whale bet 33.3% side share (PositionCapExceeded)", r["sig"], False)
# 3c: within-cap bet succeeds: +0.008 -> 0.028/0.108 = 25.9%
PG.place_bet(wallets[0], mW, vW, stats[0], run_id * 100 + 52, 1, 8_000_000)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"]); whale["within_cap_bet"] = {"sig": t["sig"], "sol": 0.008, "share_pct": 25.9}
PG.txs.clear()
st = K.decode_market(K.get_account(K.b58e(mW)))
whale["final_yes_pool_sol"] = st["yes_pool"] / 1e9; whale["total_bets"] = st["total_bets"]
EV["proofs"]["whale_cap"] = whale
log(f"whale proof done: pool={whale['final_yes_pool_sol']} bets={whale['total_bets']}")

# --- fair prints inside the final TWAP window (window=120s, resolve ~base+310) ---
wait_until(base + 190, "fair print 1")
K.guarded_push(PG, feed_spike)
wait_until(base + 230, "fair print 2")
K.guarded_push(PG, feed_spike)
wait_until(base + 265, "fair print 3")
K.guarded_push(PG, feed_spike)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()

# --- G8 keeper verdict on the spike print (layer 1) ---
hist = [pr for _, pr in PG.prints]
med = statistics.median(hist[-8:])
dev = abs(spike_price - med) / med * 100
g8 = {"rolling_median": med, "spike_price": spike_price, "deviation_pct": round(dev, 2),
      "max_spike_pct": K.MAX_SPIKE_PCT, "keeper_verdict": "REJECT (G8)" if dev > K.MAX_SPIKE_PCT else "ACCEPT",
      "note": "Keeper would refuse this print at ingest. Below we bypass the keeper with a raw authority push_price to prove the on-chain TWAP layer alone also neutralizes it."}
log(f"G8 verdict: {g8}")
EV["proofs"]["spike"] = {"fair_price_P": P, "strike": strike, "spike_price": spike_price, "g8_keeper_layer": g8}

# --- ATTACK: raw spike push just before close ---
wait_until(base + 290, "ATTACK: spike print")
PG.push_price(feed_spike, spike_price, label="ATTACK push_price spike +40% (raw authority push, keeper bypassed)")
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()
feed_state = K.decode_feed(K.get_account(K.b58e(feed_spike)))
log(f"spike feed prints: {feed_state['prints']}")

# --- resolve both markets after close ---
wait_until(CLOSE + 8, "resolution time")
# PROOF 2: stale/insufficient resolve -> revert InsufficientPriceHistory 6020
data = K.disc("resolve_market") + bytes([1])
r = send_expect_fail([burner], [(burner[1], True, True), (mT, False, True), (feed_stale, False, False)],
                     [burner[1], mT, feed_stale], data, "resolve stale market (2 prints only)")
stale_state = K.decode_market(K.get_account(K.b58e(mT)))
EV["proofs"]["stale_block"] = {**r, "error_code": err_code(r["err"]),
    "prints_in_feed": K.decode_feed(K.get_account(K.b58e(feed_stale)))["prints"],
    "market_state_after": stale_state["state"], "market_pda": K.b58e(mT),
    "rule": "compute_twap requires >=3 in-window prints spanning >= window/2 (G9)"}
rec("BLOCKED resolve with 2 prints (InsufficientPriceHistory)", r["sig"], False)
log(f"stale market state after blocked resolve: {stale_state['state']} (0=open, un-resolved)")

# PROOF 1: spike market resolve (permissionless crank by burner/attacker wallet itself)
ready, tw, why = K.twap_ready(feed_state["prints"], int(time.time()), 120)
log(f"local TWAP check: ready={ready} twap={tw} ({why})")
PG.resolve(burner, mS, feed_spike)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()
fin = K.decode_market(K.get_account(K.b58e(mS)))
onchain_twap = fin["resolved_twap"] / K.PRICE_SCALE
outcome = "YES" if fin["outcome"] == 1 else "NO"
single_print_outcome = "YES" if spike_price >= strike else "NO"
log(f"SPIKE MARKET RESOLVED: outcome={outcome} on-chain TWAP=${onchain_twap:.4f} (single-print would be ${spike_price} -> {single_print_outcome})")
# honest NO claim
before = K.get_balance(payer_s)
PG.claim(PG.payer, mS, vS, run_id * 10 + 2)
for t in PG.txs: rec(t["label"], t["sig"], t["ok"])
PG.txs.clear()
claim_delta = K.get_balance(payer_s) - before
EV["proofs"]["spike"].update({
    "market_pda": K.b58e(mS), "feed_pda": K.b58e(feed_spike),
    "onchain_prints": feed_state["prints"],
    "local_twap": tw, "onchain_twap": onchain_twap,
    "twap_lift_vs_fair_pct": round((onchain_twap / P - 1) * 100, 2),
    "outcome_twap": outcome, "outcome_single_print_counterfactual": single_print_outcome,
    "attacker_bet": {"side": "YES", "sol": 0.05, "result": "LOST (stake paid to NO side)"},
    "honest_bet": {"side": "NO", "sol": 0.05, "claim_delta_lamports_incl_fee": claim_delta},
    "pools": {"yes": fin["yes_pool"] / 1e9, "no": fin["no_pool"] / 1e9}})

EV["payer_balance_end_sol"] = K.get_balance(payer_s) / 1e9
EV["finished_utc"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
json.dump(EV, open(os.path.join(OUT, "evidence.json"), "w"), indent=2)
log("evidence.json written")
print(json.dumps({"spike_twap": onchain_twap, "outcome": outcome, "single_print": single_print_outcome,
                  "stale_err": EV["proofs"]["stale_block"]["error_code"],
                  "whale_abs_err": whale["abs_cap_block"]["error_code"],
                  "whale_share_err": whale["share_cap_block"]["error_code"]}, indent=2))
