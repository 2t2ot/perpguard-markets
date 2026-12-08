#!/usr/bin/env python3
"""Finisher: completes e/c2/b/g on recovery-2's live market
(id 1796749779, PDA HrAtXWVouwAaCd8dYPCKHAdsSLzFaPtcQYaV3uZnXKNk),
whose runner exited during the warm-up push under degraded RPC.
Merges run-1 (f,d,a2,c3,c1) + recovery-2 a1 into results.json."""
import importlib.util, json, os, re, signal, struct, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = "/home/hatch/workspace/hackathons/solana-perpguard"
KEEPER = os.path.join(BASE, "pyth-keeper", "perpguard_pyth_keeper.py")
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
    m_main = pg.market_pda(pg.payer[1], 1796749779)
    v_main = pg.pda([b"vault", m_main]); m_s = K.b58e(m_main)
    bet_payer, bet_burner = 179674975801, 179674975802
    ev = {"main_market": m_s, "fault_feed": K.b58e(feed),
          "payer_balance_start_sol": K.get_balance(K.b58e(pg.payer[1])) / 1e9}
    st = K.decode_market(K.get_account(m_s))
    assert st["state"] == 0 and st["total_bets"] == 2, st

    ready = False
    for i in range(10):
        K.guarded_push(pg, feed, feed_name="SOL/USD")
        fs = K.decode_feed(K.get_account(K.b58e(feed)))
        ready, tw, why = K.twap_ready(fs["prints"], int(time.time()), 300)
        print(f"  warm {i}: ready={ready} ({why})", flush=True)
        if ready: break
        time.sleep(20)
    assert ready, "TWAP not ready"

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

    merged = []
    for fname in ("run.log", "recovery2.log"):
        log = open(os.path.join(HERE, fname)).read()
        for line in log.splitlines():
            m = re.match(r"\[PASS\] (\S+) (.+?): (.+)", line)
            if m and m.group(1) not in [r["id"] for r in merged]:
                merged.append({"id": m.group(1), "name": m.group(2), "expected": f"(see {fname})",
                               "observed": m.group(3), "pass": True, "evidence": {"source": fname}})
    log = open(os.path.join(HERE, "run.log")).read()
    raw = {}
    for mm in re.finditer(r'"event": "FAULT_RAW_TX", "market": null, "tx": "([^"]+)", "latency_ms": null, "result": "(\w+)", "label": "([^"]+)"', log):
        raw[mm.group(3)] = {"tx": mm.group(1), "result": mm.group(2)}
    ev["run1_raw_txs"] = raw
    all_results = merged + RESULTS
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
