#!/usr/bin/env python3
"""PerpGuard fault-injection tests (devnet only).

Proves fail-safe behavior under injected faults:
  a  stale oracle feed        -> keeper HALT, no resolve tx; on-chain 6020
  b  RPC outage               -> exponential backoff, nothing sent, clean recovery
  c  unauthorized signer      -> on-chain rejection (6018 / seeds / has_one)
  d  concurrent bets          -> pool accounting sums exactly
  e  keeper killed mid-resolve-> restart resolves exactly once, no double-pay
  f  double-submit bet        -> second reverts, single debit
  g  kill switch + SIGTERM    -> sends stop; graceful shutdown (bonus)

Uses the hardened keeper (pyth-keeper/perpguard_pyth_keeper_hardened.py).
Writes results.json next to this script. Devnet only; small amounts.
"""
import importlib.util, json, os, re, signal, struct, subprocess, sys, threading, time

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = "/home/hatch/workspace/hackathons/solana-perpguard"
KEEPER = os.path.join(BASE, "pyth-keeper", "perpguard_pyth_keeper_hardened.py")

spec = importlib.util.spec_from_file_location("keeper", KEEPER)
K = importlib.util.module_from_spec(spec)
spec.loader.exec_module(K)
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
    if m: return int(m.group(1), 16)
    return None

def raw_send_once(pg, signers, accounts, ix_accounts, data, label):
    """Send with skipPreflight so expected failures land on-chain with a
    definitive InstructionError (fast + unambiguous evidence)."""
    accounts = accounts + [(pg.PROGRAM, False, False)]
    bh = K.get_blockhash()
    tx = K.build_tx(signers, accounts, [(pg.PROGRAM, ix_accounts, data)], bh)
    import base64 as b64
    r = K.rpc("sendTransaction", [b64.b64encode(tx).decode(),
              {"encoding": "base64", "skipPreflight": True, "preflightCommitment": "confirmed"}])
    if "error" in r:
        return ("senderr", r["error"])
    sig = r["result"]
    st, info = K.confirm(sig)
    K.log_event("FAULT_RAW_TX", tx=sig, result=st, label=label, error=str(info)[:200] if st != "ok" else None)
    return (st, info, sig)

def create_market_raw(pg, feed, market_id, kind, resolve_mode, question, close_time, max_bet, twap_window, threshold_usd, above=True):
    market = pg.market_pda(pg.payer[1], market_id)
    vault = pg.pda([b"vault", market])
    q = question.encode()
    data = (K.disc("create_market") + struct.pack("<Q", market_id) + bytes([kind, resolve_mode])
            + struct.pack("<I", len(q)) + q + struct.pack("<q", close_time)
            + struct.pack("<Q", max_bet) + struct.pack("<q", twap_window)
            + struct.pack("<Q", int(round(threshold_usd * K.PRICE_SCALE))) + bytes([1 if above else 0]))
    pg.send([pg.payer],
            [(pg.payer[1], True, True), (market, False, True), (vault, False, True),
             (feed, False, False), (pg.SYSTEM, False, False)],
            [pg.payer[1], market, vault, feed, pg.SYSTEM], data,
            f"fault create_market id={market_id} mode={resolve_mode}", market=market)
    return market, vault

def resolve_ix(pg, caller_kp, market, feed):
    data = K.disc("resolve_market") + bytes([1])
    return ([caller_kp], [(caller_kp[1], True, True), (market, False, True), (feed, False, False)],
            [caller_kp[1], market, feed], data)

def wait_until(ts, label=""):
    while int(time.time()) < ts:
        time.sleep(2)
    if label: print(f"  reached {label}", flush=True)

def main():
    pg = K.PG()
    burner = K.get_burner(pg)
    payer_s = K.b58e(pg.payer[1])
    bal0 = K.get_balance(payer_s) / 1e9
    print(f"payer {payer_s} balance {bal0} SOL", flush=True)
    assert bal0 > 0.5, "payer too low for fault tests"
    run_id = int(time.time())
    ev = {"run_id": run_id, "payer": payer_s, "payer_balance_start_sol": bal0}

    sol = K.read_pyth("SOL/USD")
    assert sol["ok"], f"SOL feed not fresh at start: {sol['rejects']}"
    spot = sol["price"]; strike = round(spot * 2) / 2
    ev["spot"] = spot; ev["strike"] = strike

    # Isolated fault feed (judge feed 20261208 untouched)
    feed = pg.init_feed(20261209)
    ev["fault_feed"] = K.b58e(feed)

    t0 = int(time.time())
    # Markets created up-front so their clocks run in parallel.
    m_stale, v_stale = create_market_raw(pg, feed, run_id + 11, 0, 0,
        "FAULT stale-feed market", t0 + 75, 1_000_000_000, 60, strike, True)
    m_att, v_att = create_market_raw(pg, feed, run_id + 12, 0, 1,
        "FAULT attested market", t0 + 150, 1_000_000_000, 60, strike, True)
    m_main, v_main = create_market_raw(pg, feed, run_id + 13, 0, 0,
        f"FAULT main SOL above ${strike:.2f}?", t0 + 420, 1_000_000_000, 120, strike, True)
    ev["markets"] = {"stale": K.b58e(m_stale), "attested": K.b58e(m_att), "main": K.b58e(m_main)}

    # ---------- a1: stale oracle -> keeper HALT, no push ----------
    txs_before = len(pg.txs)
    prints_before = K.decode_feed(K.get_account(K.b58e(feed)))["count"]
    v = K.guarded_push(pg, feed, feed_name="BTC/USD")
    fs = K.decode_feed(K.get_account(K.b58e(feed)))
    record("a1", "Stale BTC feed rejected at ingest (G6), no push tx",
           "HALT logged, rejects contain G6, zero txs sent, feed unchanged",
           f"ok={v['ok']} rejects={v['rejects']} txs_delta={len(pg.txs)-txs_before} feed_prints={fs['count']}",
           (not v["ok"]) and any(r.startswith("G6") for r in v["rejects"])
           and len(pg.txs) == txs_before and fs["count"] == prints_before,
           {"age_secs": v.get("age_secs")})

    # One fresh print only -> on-chain TWAP history insufficient (stale/insufficient path)
    K.guarded_push(pg, feed, feed_name="SOL/USD")

    # ---------- f: double-submit bet on M_main ----------
    s_payer = pg.init_stats(pg.payer, m_main)
    bet_id_f = run_id * 100 + 1
    pg.place_bet(pg.payer, m_main, v_main, s_payer, bet_id_f, 1, 30_000_000)
    st = K.decode_market(K.get_account(K.b58e(m_main)))
    pool_after_first = (st["yes_pool"], st["no_pool"], st["total_bets"])
    bet_pda = pg.pda([b"bet", m_main, pg.payer[1], struct.pack("<Q", bet_id_f)])
    data = K.disc("place_bet") + struct.pack("<Q", bet_id_f) + bytes([1]) + struct.pack("<Q", 30_000_000)
    res = raw_send_once(pg, [pg.payer],
        [(pg.payer[1], True, True), (m_main, False, True), (v_main, False, True),
         (bet_pda, False, True), (s_payer, False, True), (pg.SYSTEM, False, False)],
        [pg.payer[1], m_main, v_main, bet_pda, s_payer, pg.SYSTEM], data, "fault double-submit bet")
    st2 = K.decode_market(K.get_account(K.b58e(m_main)))
    pool_after_second = (st2["yes_pool"], st2["no_pool"], st2["total_bets"])
    record("f", "Double-submit bet (same bet_id) reverts, single debit",
           "second tx errors on-chain; pools/total_bets unchanged (0.03 YES, 1 bet)",
           f"second={res[0]} err={str(res[1])[:160]} pool {pool_after_first} -> {pool_after_second}",
           res[0] == "err" and pool_after_first == pool_after_second == (30_000_000, 0, 1),
           {"tx": res[2] if len(res) > 2 else None, "custom_code": custom_code(res[1])})

    # ---------- d: concurrent bets from 6 distinct wallets ----------
    wallets = []
    for i in range(6):
        seed = os.urandom(32); pub = K.pubkey_from_seed(seed)
        wallets.append((seed, pub))
    # Persist ephemeral bettor keys (0600) so a crashed run can still claim.
    wpath = os.path.join(HERE, "wallets.json")
    with open(wpath, "w") as f:
        json.dump([list(s + p) for s, p in wallets], f)
    os.chmod(wpath, 0o600)
    # fund all six in one tx (6 System transfers)
    ixs = []
    accts = [(pg.payer[1], True, True), (pg.SYSTEM, False, False)]
    for seed, pub in wallets:
        accts.append((pub, False, True))
        ixs.append((pg.SYSTEM, [pg.payer[1], pub], struct.pack("<I", 2) + struct.pack("<Q", 60_000_000)))
    bh = K.get_blockhash()
    tx = K.build_tx([pg.payer], accts, ixs, bh)
    import base64 as b64
    r = K.rpc("sendTransaction", [b64.b64encode(tx).decode(), {"encoding": "base64", "skipPreflight": False, "preflightCommitment": "confirmed"}])
    fund_sig = r["result"]; stc, _ = K.confirm(fund_sig)
    assert stc == "ok", "funding tx failed"
    stats = [pg.init_stats(w, m_main) for w in wallets]
    amounts = [20_000_000] * 6
    sides = [1, 1, 1, 2, 2, 2]
    bet_ids = [run_id * 100 + 10 + i for i in range(6)]
    outcomes = {}
    def bet_thread(i):
        w = wallets[i]
        bet = pg.pda([b"bet", m_main, w[1], struct.pack("<Q", bet_ids[i])])
        data = K.disc("place_bet") + struct.pack("<Q", bet_ids[i]) + bytes([sides[i]]) + struct.pack("<Q", amounts[i])
        for attempt in range(3):
            res = raw_send_once(pg, [w],
                [(w[1], True, True), (m_main, False, True), (v_main, False, True),
                 (bet, False, True), (stats[i], False, True), (pg.SYSTEM, False, False)],
                [w[1], m_main, v_main, bet, stats[i], pg.SYSTEM], data, f"fault concurrent bet {i}")
            if res[0] == "ok":
                outcomes[i] = res; return
            time.sleep(2)
        outcomes[i] = res
    threads = [threading.Thread(target=bet_thread, args=(i,)) for i in range(6)]
    [t.start() for t in threads]; [t.join() for t in threads]
    ok_count = sum(1 for r in outcomes.values() if r[0] == "ok")
    st = K.decode_market(K.get_account(K.b58e(m_main)))
    exp_yes = 30_000_000 + 60_000_000; exp_no = 60_000_000
    record("d", "6 concurrent bets -> exact pool accounting",
           f"all 6 land; YES={exp_yes} NO={exp_no} total_bets=7",
           f"landed={ok_count}/6 YES={st['yes_pool']} NO={st['no_pool']} total_bets={st['total_bets']}",
           ok_count == 6 and st["yes_pool"] == exp_yes and st["no_pool"] == exp_no and st["total_bets"] == 7,
           {"fund_tx": fund_sig, "bet_txs": [outcomes[i][2] if len(outcomes[i]) > 2 else None for i in range(6)]})
    ev["concurrent"] = {"wallets": [K.b58e(w[1]) for w in wallets], "bet_ids": bet_ids,
                        "sides": sides, "amounts": amounts}

    # ---------- a2: stale/insufficient TWAP -> keeper HALT + on-chain 6020 ----------
    wait_until(t0 + 78, "stale market close")
    txs_before = len(pg.txs)
    res_k = pg.resolve(burner, m_stale, feed)
    txs_sent_by_keeper = len(pg.txs) - txs_before
    sgn, accts, ix_accts, data = resolve_ix(pg, burner, m_stale, feed)
    res_raw = raw_send_once(pg, sgn, accts, ix_accts, data, "fault raw resolve stale market")
    code = custom_code(res_raw[1]) if len(res_raw) > 1 else None
    stm = K.decode_market(K.get_account(K.b58e(m_stale)))
    record("a2", "Stale/insufficient TWAP: keeper halts; raw resolve reverts 6020",
           "keeper returns halted-* with 0 txs; raw on-chain resolve = Custom 6020; market still OPEN",
           f"keeper={res_k} keeper_txs={txs_sent_by_keeper} raw={res_raw[0]} code={code} state={stm['state']}",
           str(res_k).startswith("halted") and txs_sent_by_keeper == 0 and code == 6020 and stm["state"] == 0,
           {"raw_tx": res_raw[2] if len(res_raw) > 2 else None})

    # ---------- c: unauthorized signers ----------
    # c3 first (market still open): set_paused by non-authority burner
    data = K.disc("set_paused") + bytes([1])
    res = raw_send_once(pg, [burner],
        [(burner[1], True, True), (m_main, False, True)],
        [burner[1], m_main], data, "fault set_paused by burner")
    stm = K.decode_market(K.get_account(K.b58e(m_main)))
    record("c3", "set_paused by non-authority rejected",
           "tx errors (has_one authority); market.paused stays false",
           f"res={res[0]} err={str(res[1])[:160]} paused={stm.get('paused')}",
           res[0] == "err" and stm.get("paused") in (0, False),
           {"tx": res[2] if len(res) > 2 else None, "custom_code": custom_code(res[1])})

    # c1: attested-mode resolve by non-authority
    wait_until(t0 + 153, "attested market close")
    sgn, accts, ix_accts, data = resolve_ix(pg, burner, m_att, feed)
    res = raw_send_once(pg, sgn, accts, ix_accts, data, "fault attested resolve by burner")
    code = custom_code(res[1]) if len(res) > 1 else None
    stm = K.decode_market(K.get_account(K.b58e(m_att)))
    record("c1", "Attested resolve by non-authority rejected (OnlyAuthority 6018)",
           "Custom 6018; market still OPEN",
           f"res={res[0]} code={code} state={stm['state']}",
           code == 6018 and stm["state"] == 0,
           {"tx": res[2] if len(res) > 2 else None})

    # ---------- warm TWAP for M_main, then e: kill mid-resolution ----------
    close_main = t0 + 420
    print("warming TWAP for main market...", flush=True)
    while int(time.time()) < close_main - 5:
        K.guarded_push(pg, feed, feed_name="SOL/USD")
        time.sleep(6)
    # Readiness gate: keep pushing until the on-chain TWAP is actually
    # resolvable (devnet tx latency makes fixed cadences unreliable).
    for _ in range(12):
        K.guarded_push(pg, feed, feed_name="SOL/USD")
        fs = K.decode_feed(K.get_account(K.b58e(feed)))
        ready, tw, why = K.twap_ready(fs["prints"], int(time.time()), 120)
        print(f"  twap readiness: {ready} ({why})", flush=True)
        if ready and int(time.time()) >= close_main:
            break
        time.sleep(6)
    wait_until(close_main + 3, "main market close")

    def run_resolve_subprocess(env_extra=None, kill_after=None):
        env = dict(os.environ); env.update(env_extra or {})
        p = subprocess.Popen([sys.executable, KEEPER, "resolve", K.b58e(m_main)],
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env, text=True)
        if kill_after:
            time.sleep(kill_after)
            p.send_signal(signal.SIGKILL)
        out, _ = p.communicate(timeout=300)
        return p.returncode, out

    rc1, out1 = run_resolve_subprocess(kill_after=2.5)
    st_mid = K.decode_market(K.get_account(K.b58e(m_main)))
    rc2, out2 = run_resolve_subprocess()
    st_after2 = K.decode_market(K.get_account(K.b58e(m_main)))
    rc3, out3 = run_resolve_subprocess()
    ev["kill_test"] = {"rc_killed": rc1, "state_after_kill": st_mid["state"],
                       "rc_restart": rc2, "state_after_restart": st_after2["state"],
                       "out_killed_tail": out1[-800:], "out_restart_tail": out2[-1200:],
                       "out_third_tail": out3[-800:]}
    # Claims: verify payout math + no double-pay
    st = K.decode_market(K.get_account(K.b58e(m_main)))
    outcome = st["outcome"]; total_pool = st["yes_pool"] + st["no_pool"]
    win_pool = st["yes_pool"] if outcome == 1 else st["no_pool"]
    bettors = [(pg.payer, bet_id_f, 1, 30_000_000)] + \
              [(wallets[i], bet_ids[i], sides[i], amounts[i]) for i in range(6)]
    paid_total = 0; claim_rows = []
    for kp, bid, side, amt in bettors:
        before = K.get_balance(K.b58e(kp[1]))
        try:
            sig = pg.claim(kp, m_main, v_main, bid)
        except Exception as e:
            claim_rows.append({"bettor": K.b58e(kp[1]), "bet_id": bid, "side": side,
                               "expected_payout": -1, "delta_incl_fee": 0, "tx": f"FAILED {e}"})
            continue
        after = K.get_balance(K.b58e(kp[1]))
        delta = after - before  # payout - fee (5000)
        expected_payout = (amt * total_pool // win_pool) if side == outcome else 0
        paid_total += expected_payout
        claim_rows.append({"bettor": K.b58e(kp[1]), "bet_id": bid, "side": side,
                           "expected_payout": expected_payout, "delta_incl_fee": delta,
                           "tx": sig if isinstance(sig, str) else str(sig)})
    # double-claim attempt by a winner
    winner = next(b for b in bettors if b[2] == outcome)
    bet_pda = pg.pda([b"bet", m_main, winner[0][1], struct.pack("<Q", winner[1])])
    data = K.disc("claim") + struct.pack("<Q", winner[1])
    res_dc = raw_send_once(pg, [winner[0]],
        [(winner[0][1], True, True), (m_main, False, False), (v_main, False, True), (bet_pda, False, True)],
        [winner[0][1], m_main, v_main, bet_pda], data, "fault double claim")
    code_dc = custom_code(res_dc[1]) if len(res_dc) > 1 else None
    payouts_ok = all(abs((r["delta_incl_fee"] + 5000) - r["expected_payout"]) <= 5000 for r in claim_rows)
    record("e", "Keeper SIGKILL mid-resolution -> restart: exactly one resolution, no double-pay",
           "market resolved once; 3rd resolve is duplicate-skip; payouts == parimutuel math; double-claim = 6014",
           f"state kill={st_mid['state']} restart={st_after2['state']} outcome={'YES' if outcome==1 else 'NO'} "
           f"twap=${st['resolved_twap']/K.PRICE_SCALE:.4f} paid_total={paid_total} pool={total_pool} "
           f"payouts_ok={payouts_ok} double_claim_code={code_dc} third_skip={'DUPLICATE_RESOLVE_SKIPPED' in out3}",
           st_after2["state"] == 1 and payouts_ok and paid_total <= total_pool
           and code_dc == 6014 and "DUPLICATE_RESOLVE_SKIPPED" in out3,
           {"claims": claim_rows, "double_claim_tx": res_dc[2] if len(res_dc) > 2 else None})

    # c2: claim someone else's bet (wrong signer) -> seeds constraint
    loser_bet = next(b for b in bettors if b[2] != outcome)
    wrong_bet_pda = pg.pda([b"bet", m_main, loser_bet[0][1], struct.pack("<Q", loser_bet[1])])
    data = K.disc("claim") + struct.pack("<Q", loser_bet[1])
    res = raw_send_once(pg, [burner],
        [(burner[1], True, True), (m_main, False, False), (v_main, False, True), (wrong_bet_pda, False, True)],
        [burner[1], m_main, v_main, wrong_bet_pda], data, "fault claim by wrong signer")
    record("c2", "Claim by wrong signer rejected (bet PDA seeds bind bettor)",
           "tx errors on-chain; no payout to wrong signer",
           f"res={res[0]} err={str(res[1])[:200]}",
           res[0] == "err",
           {"tx": res[2] if len(res) > 2 else None, "custom_code": custom_code(res[1])})

    # ---------- b: RPC outage -> backoff, nothing sent, clean recovery ----------
    env_dead = {"PERPGUARD_RPC_URLS": "http://127.0.0.1:9/dead", "PERPGUARD_RPC_MAX_ATTEMPTS": "5"}
    rc, out = run_resolve_subprocess(env_extra=env_dead)
    backoffs = [float(x) for x in re.findall(r'"backoff_s":\s*([0-9.]+)', out)]
    sent = out.count('"TX_SENT"') + out.count('"TX_CONFIRMED"')
    rc_r, out_r = run_resolve_subprocess()
    record("b", "RPC outage: exponential backoff, zero sends, clean recovery",
           "RPC_RETRY backoffs grow (~0.5,1,2,4s+jitter), RPC_OUTAGE, 0 TX_SENT; recovery run = DUPLICATE_RESOLVE_SKIPPED",
           f"backoffs={backoffs} tx_events={sent} outage={'RPC_OUTAGE' in out} recovery_skip={'DUPLICATE_RESOLVE_SKIPPED' in out_r}",
           len(backoffs) >= 3 and backoffs[-1] > backoffs[0] and sent == 0
           and "RPC_OUTAGE" in out and "DUPLICATE_RESOLVE_SKIPPED" in out_r,
           {"dead_rc": rc, "recovery_rc": rc_r})

    # ---------- g: kill switch + graceful SIGTERM ----------
    rc, out = run_resolve_subprocess(env_extra={"PERPGUARD_HALT": "1"})
    ks_ok = "KILL_SWITCH" in out and '"TX_SENT"' not in out
    p = subprocess.Popen([sys.executable, KEEPER, "daemon", "5", "3"],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    time.sleep(9)
    p.send_signal(signal.SIGTERM)
    out_d, _ = p.communicate(timeout=180)
    sig_ok = "SHUTDOWN_REQUESTED" in out_d and p.returncode == 0
    record("g", "Kill switch stops sends; SIGTERM shuts down gracefully",
           "PERPGUARD_HALT=1 -> KILL_SWITCH, 0 sends; daemon SIGTERM -> SHUTDOWN_REQUESTED + exit 0",
           f"kill_switch_ok={ks_ok} sigterm_ok={sig_ok} daemon_rc={p.returncode}",
           ks_ok and sig_ok,
           {"daemon_tail": out_d[-600:]})

    ev["payer_balance_end_sol"] = K.get_balance(payer_s) / 1e9
    out_doc = {"evidence": ev, "results": RESULTS,
               "passed": sum(1 for r in RESULTS if r["pass"]), "total": len(RESULTS)}
    with open(os.path.join(HERE, "results.json"), "w") as f:
        json.dump(out_doc, f, indent=2)
    print(f"\n{out_doc['passed']}/{out_doc['total']} fault tests passed", flush=True)
    print(f"payer balance: {ev['payer_balance_start_sol']} -> {ev['payer_balance_end_sol']} SOL", flush=True)
    return 0 if out_doc["passed"] == out_doc["total"] else 1

if __name__ == "__main__":
    sys.exit(main())
