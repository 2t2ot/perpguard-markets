#!/usr/bin/env python3
"""Recovery-2 fault tests (e/c2/b/g + a1) on a fresh 300s-window market.

Why a new market: during recovery-1, devnet RPC latency degraded to
~100s per push, so a 60s TWAP window could never accumulate 3 in-window
prints — the keeper correctly halted (fail-closed). A 300s window is
resolvable at that latency and exercises the identical kill/restart,
claim, outage, and kill-switch paths. Merges run-1 results
(f, d, a2, c3, c1) into results.json. Devnet only."""
import importlib.util, json, os, re, signal, struct, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = "/home/hatch/workspace/hackathons/solana-perpguard"
KEEPER = os.path.join(BASE, "pyth-keeper", "perpguard_pyth_keeper_hardened.py")
spec = importlib.util.spec_from_file_location("keeper", KEEPER)
K = importlib.util.module_from_spec(spec); spec.loader.exec_module(K)
K.load_status()

RESULTS = []
def record(tid, name, expected, observed, passed, evidence=None):
    RESULTS.append({"id": tid, "name": name, "expected": expected,
                    "observed": observed, "pass": bool(passed), "evidence": evidence or {}})
    print(f"[{'PASS' if passed else 'FAIL'}] {tid} {name}: {observed}", flush=True)

def custom_code(err):
    s = str(err)
    m = re.search(r"'Custom':\s*(\d+)", s) or re.search(r'"Custom":\s*(\d+)', s)
    if m: return int(m.group(1))
    m = re.search(r"custom program error:\s*0x([0-9a-fA-F]+)", s)
    return int(m.group(1), 16) if m else None

def raw_send_once(pg, signers, accounts, ix_accounts, data, label):
    import base64 as b64
    accounts = accounts + [(pg.PROGRAM, False, False)]
    tx = K.build_tx(signers, accounts, [(pg.PROGRAM, ix_accounts, data)], K.get_blockhash())
    r = K.rpc("sendTransaction", [b64.b64encode(tx).decode(),
              {"encoding": "base64", "skipPreflight": True, "preflightCommitment": "confirmed"}])
    if "error" in r: return ("senderr", r["error"])
    sig = r["result"]; st, info = K.confirm(sig)
    K.log_event("FAULT_RAW_TX", tx=sig, result=st, label=label, error=str(info)[:200] if st != "ok" else None)
    return (st, info, sig)

def run_resolve(market_s, env_extra=None, kill_after=None):
    env = dict(os.environ); env.update(env_extra or {})
    p = subprocess.Popen([sys.executable, KEEPER, "resolve", market_s],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env, text=True)
    if kill_after:
        time.sleep(kill_after); p.send_signal(signal.SIGKILL)
    out, _ = p.communicate(timeout=600)
    return p.returncode, out

def main():
    pg = K.PG(); burner = K.get_burner(pg)
    feed = pg.feed_pda(pg.payer[1], 20261209)
    run2 = int(time.time())
    ev = {"recovery2_run_id": run2, "fault_feed": K.b58e(feed),
          "payer_balance_start_sol": K.get_balance(K.b58e(pg.payer[1])) / 1e9}
    sol = K.read_pyth("SOL/USD"); assert sol["ok"], sol["rejects"]
    strike = round(sol["price"] * 2) / 2
    close = run2 + 420
    m_main, v_main = pg.create_market(feed, run2 + 21, 0,
        f"FAULT2 SOL above ${strike:.2f}? (300s TWAP)", close, 1_000_000_000, 300, strike, True)
    m_s = K.b58e(m_main); ev["main_market"] = m_s; ev["strike"] = strike
    if K.get_balance(K.b58e(burner[1])) < 80_000_000:
        pg.transfer(burner[1], 80_000_000)
    s1 = pg.init_stats(pg.payer, m_main); s2 = pg.init_stats(burner, m_main)
    bet_payer = run2 * 100 + 1; bet_burner = run2 * 100 + 2
    pg.place_bet(pg.payer, m_main, v_main, s1, bet_payer, 1, 30_000_000)
    pg.place_bet(burner, m_main, v_main, s2, bet_burner, 2, 30_000_000)

    # a1
    txs_before = len(pg.txs)
    prints_before = K.decode_feed(K.get_account(K.b58e(feed)))["count"]
    v = K.guarded_push(pg, feed, feed_name="BTC/USD")
    prints_after = K.decode_feed(K.get_account(K.b58e(feed)))["count"]
    record("a1", "Stale BTC feed rejected at ingest (G6), no push tx",
           "HALT logged, G6 reject, zero txs, on-chain print count unchanged",
           f"ok={v['ok']} rejects={v['rejects']} txs_delta={len(pg.txs)-txs_before} prints {prints_before}->{prints_after}",
           (not v["ok"]) and any(r.startswith("G6") for r in v["rejects"])
           and len(pg.txs) == txs_before and prints_after == prints_before,
           {"age_secs": v.get("age_secs")})

    # warm until on-chain readiness (300s window tolerates slow RPC)
    ready = False
    for i in range(16):
        K.guarded_push(pg, feed, feed_name="SOL/USD")
        fs = K.decode_feed(K.get_account(K.b58e(feed)))
        ready, tw, why = K.twap_ready(fs["prints"], int(time.time()), 300)
        print(f"  warm {i}: ready={ready} ({why}) now-close={int(time.time())-close}", flush=True)
        if ready and int(time.time()) >= close: break
        time.sleep(5)
    assert ready and int(time.time()) >= close, "TWAP not ready after warm loop"

    # e: kill mid-resolution, restart, wipe-local-state recovery
    rc1, out1 = run_resolve(m_s, kill_after=2.5)
    st_mid = K.decode_market(K.get_account(m_s))
    rc2, out2 = run_resolve(m_s)
    st2 = K.decode_market(K.get_account(m_s))
    status_bak = K.STATUS_FILE + ".pre-recovery-test"
    if os.path.exists(K.STATUS_FILE): os.rename(K.STATUS_FILE, status_bak)
    rc3, out3 = run_resolve(m_s)
    recovery_ok = '"market_resolved": true' in out3 and "DUPLICATE_RESOLVE_SKIPPED" in out3
    if os.path.exists(status_bak): os.replace(status_bak, K.STATUS_FILE)
    st = K.decode_market(K.get_account(m_s))
    outcome = st["outcome"]; total_pool = st["yes_pool"] + st["no_pool"]
    win_pool = st["yes_pool"] if outcome == 1 else st["no_pool"]
    ev["kill_test"] = {"rc_killed": rc1, "state_after_kill": st_mid["state"],
                       "rc_restart": rc2, "state_after_restart": st2["state"],
                       "out_killed_tail": out1[-600:], "out_restart_tail": out2[-1000:],
                       "out_recovery_tail": out3[-1000:]}

    # c2: wrong signer claims payer's bet
    bet_pda = pg.pda([b"bet", m_main, pg.payer[1], struct.pack("<Q", bet_payer)])
    data = K.disc("claim") + struct.pack("<Q", bet_payer)
    res = raw_send_once(pg, [burner],
        [(burner[1], True, True), (m_main, False, False), (v_main, False, True), (bet_pda, False, True)],
        [burner[1], m_main, v_main, bet_pda], data, "fault claim by wrong signer")
    record("c2", "Claim by wrong signer rejected (bet PDA seeds bind bettor)",
           "tx errors on-chain; no payout to wrong signer",
           f"res={res[0]} err={str(res[1])[:200]}",
           res[0] == "err",
           {"tx": res[2] if len(res) > 2 else None, "custom_code": custom_code(res[1])})

    # e claims: both bettors claim; exact math; double-claim 6014
    rows = []; paid = 0
    for kp, bid, side in [(pg.payer, bet_payer, 1), (burner, bet_burner, 2)]:
        before = K.get_balance(K.b58e(kp[1]))
        sig = pg.claim(kp, m_main, v_main, bid)
        after = K.get_balance(K.b58e(kp[1]))
        exp = (30_000_000 * total_pool // win_pool) if side == outcome else 0
        paid += exp
        rows.append({"bettor": K.b58e(kp[1]), "side": side, "expected": exp,
                     "delta_incl_fee": after - before, "tx": sig if isinstance(sig, str) else str(sig)})
    res_dc = raw_send_once(pg, [pg.payer],
        [(pg.payer[1], True, True), (m_main, False, False), (v_main, False, True), (bet_pda, False, True)],
        [pg.payer[1], m_main, v_main, bet_pda], data, "fault double claim")
    code_dc = custom_code(res_dc[1]) if len(res_dc) > 1 else None
    payouts_ok = all(abs((r["delta_incl_fee"] + 5000) - r["expected"]) <= 5000 for r in rows)
    record("e", "Keeper SIGKILL mid-resolution -> restart: exactly one resolution, no double-pay",
           "resolved once; wiped-local-state run skips duplicate from chain state; payouts == parimutuel math; double-claim = 6014",
           f"state kill={st_mid['state']} restart={st2['state']} recovery_from_chain={recovery_ok} "
           f"outcome={'YES' if outcome==1 else 'NO'} twap=${st['resolved_twap']/K.PRICE_SCALE:.4f} "
           f"paid={paid} pool={total_pool} payouts_ok={payouts_ok} double_claim_code={code_dc}",
           st2["state"] == 1 and recovery_ok and payouts_ok and paid <= total_pool and code_dc == 6014,
           {"claims": rows, "double_claim_tx": res_dc[2] if len(res_dc) > 2 else None})

    # b: RPC outage
    rc, out = run_resolve(m_s, env_extra={"PERPGUARD_RPC_URLS": "http://127.0.0.1:9/dead",
                                          "PERPGUARD_RPC_MAX_ATTEMPTS": "5"})
    backoffs = [float(x) for x in re.findall(r'"backoff_s":\s*([0-9.]+)', out)]
    sent = out.count('"TX_SENT"') + out.count('"TX_CONFIRMED"')
    rc_r, out_r = run_resolve(m_s)
    record("b", "RPC outage: exponential backoff, zero sends, clean recovery",
           "RPC_RETRY backoffs grow, RPC_OUTAGE, 0 TX_SENT; recovery = DUPLICATE_RESOLVE_SKIPPED",
           f"backoffs={backoffs} tx_events={sent} outage={'RPC_OUTAGE' in out} recovery_skip={'DUPLICATE_RESOLVE_SKIPPED' in out_r}",
           len(backoffs) >= 3 and backoffs[-1] > backoffs[0] and sent == 0
           and "RPC_OUTAGE" in out and "DUPLICATE_RESOLVE_SKIPPED" in out_r,
           {"dead_rc": rc, "recovery_rc": rc_r})

    # g: kill switch + SIGTERM
    rc, out = run_resolve(m_s, env_extra={"PERPGUARD_HALT": "1"})
    ks_ok = "KILL_SWITCH" in out and '"TX_SENT"' not in out
    p = subprocess.Popen([sys.executable, KEEPER, "daemon", "5", "3"],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    time.sleep(9); p.send_signal(signal.SIGTERM)
    out_d, _ = p.communicate(timeout=300)
    sig_ok = "SHUTDOWN_REQUESTED" in out_d and p.returncode == 0
    record("g", "Kill switch stops sends; SIGTERM shuts down gracefully",
           "PERPGUARD_HALT=1 -> KILL_SWITCH, 0 sends; daemon SIGTERM -> SHUTDOWN_REQUESTED + exit 0",
           f"kill_switch_ok={ks_ok} sigterm_ok={sig_ok} daemon_rc={p.returncode}",
           ks_ok and sig_ok, {"daemon_tail": out_d[-600:]})

    # merge run-1 results
    run1 = []
    log = open(os.path.join(HERE, "run.log")).read()
    for line in log.splitlines():
        m = re.match(r"\[PASS\] (\S+) (.+?): (.+)", line)
        if m:
            run1.append({"id": m.group(1), "name": m.group(2), "expected": "(see run.log)",
                         "observed": m.group(3), "pass": True, "evidence": {"source": "run.log run 1"}})
    raw = {}
    for mm in re.finditer(r'"event": "FAULT_RAW_TX", "market": null, "tx": "([^"]+)", "latency_ms": null, "result": "(\w+)", "label": "([^"]+)"', log):
        raw[mm.group(3)] = {"tx": mm.group(1), "result": mm.group(2)}
    ev["run1_raw_txs"] = raw
    all_results = run1 + RESULTS
    order = {"a1": 0, "a2": 1, "b": 2, "c1": 3, "c2": 4, "c3": 5, "d": 6, "e": 7, "f": 8, "g": 9}
    all_results.sort(key=lambda r: order.get(r["id"], 99))
    ev["payer_balance_end_sol"] = K.get_balance(K.b58e(pg.payer[1])) / 1e9
    doc = {"evidence": ev, "results": all_results,
           "passed": sum(1 for r in all_results if r["pass"]), "total": len(all_results)}
    with open(os.path.join(HERE, "results.json"), "w") as f:
        json.dump(doc, f, indent=2)
    print(f"\n{doc['passed']}/{doc['total']} fault tests passed (merged)", flush=True)
    return 0 if doc["passed"] == doc["total"] else 1

if __name__ == "__main__":
    sys.exit(main())
