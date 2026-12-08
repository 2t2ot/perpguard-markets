#!/usr/bin/env python3
"""Recovery 2: resolve markets A/B with fresh Pyth prints (margin vs clock
skew), claim, retry perp-lite, leave judge market live. Dec 8, 2026."""
import sys, os, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from perpguard_pyth_keeper import PG, get_burner, guarded_push, read_pyth, twap_ready, decode_market, decode_feed, get_account, get_balance, b58e, PRICE_SCALE, KEEPER_DIR

RUN = 1796739294
pg = PG()
burner = get_burner(pg)
feed = pg.feed_pda(pg.payer[1], 20261208)
mA = pg.market_pda(pg.payer[1], RUN); vA = pg.pda([b"vault", mA])
mB = pg.market_pda(pg.payer[1], RUN + 1); vB = pg.pda([b"vault", mB])
mP = pg.market_pda(pg.payer[1], RUN + 2); vP = pg.pda([b"vault", mP])
fs = decode_feed(get_account(b58e(feed)))
pg.prints = list(fs["prints"])
print(f"prints on-chain: {pg.prints}", flush=True)
print(f"payer {get_balance(b58e(pg.payer[1]))/1e9} SOL burner {get_balance(b58e(burner[1]))/1e9} SOL", flush=True)
for tag, m in [("A", mA), ("B", mB), ("P", mP)]:
    st = decode_market(get_account(b58e(m)))
    print(f"{tag}: state={st['state']} outcome={st['outcome']} yes={st['yes_pool']/1e9} no={st['no_pool']/1e9} close={st['close_time']} twapwin={st['twap_window']}", flush=True)

markets = {
    "A": {"pda": b58e(mA), "vault": b58e(vA), "market_id": RUN, "close": 1796739578, "twap_window": 120, "strike": 60.0, "above": True,
          "question": "SOL above $60.00 in 4 min? (Pyth TWAP)",
          "bets": [{"bettor": b58e(pg.payer[1]), "bet_id": RUN * 10 + 1, "side": "YES", "sol": 0.08},
                   {"bettor": b58e(burner[1]), "bet_id": RUN * 10 + 2, "side": "NO", "sol": 0.08}]},
    "B": {"pda": b58e(mB), "vault": b58e(vB), "market_id": RUN + 1, "close": 1796739758, "twap_window": 180, "strike": 60.5, "above": False,
          "question": "SOL below $60.50 in 7 min? (Pyth TWAP)",
          "bets": [{"bettor": b58e(pg.payer[1]), "bet_id": RUN * 10 + 3, "side": "YES", "sol": 0.05},
                   {"bettor": b58e(burner[1]), "bet_id": RUN * 10 + 4, "side": "NO", "sol": 0.09}]},
}

def ready_margin(window, min_prints=4, extra_span=30):
    now = int(time.time())
    ws = now - window
    inw = [(ts, pr) for ts, pr in pg.prints if ts >= ws]
    if len(inw) < min_prints: return False, None, f"{len(inw)} inw prints < {min_prints}"
    if now - inw[0][0] < window / 2 + extra_span: return False, None, f"span {now-inw[0][0]}s < {window/2+extra_span}s"
    ok, tw, why = twap_ready(pg.prints, now, window)
    return ok, tw, why

resolved = {}
perp = {"pda": b58e(mP), "vault": b58e(vP), "market_id": RUN + 2, "opened": False, "closed": False}
t_start = int(time.time())
while True:
    now = int(time.time())
    for tag, m, v in [("A", mA, vA), ("B", mB, vB)]:
        if tag in resolved: continue
        st = decode_market(get_account(b58e(m)))
        if st["state"] == 1:
            resolved[tag] = {"outcome": "YES" if st["outcome"] == 1 else "NO", "resolved_twap": st["resolved_twap"] / PRICE_SCALE,
                             "yes_pool_sol": st["yes_pool"] / 1e9, "no_pool_sol": st["no_pool"] / 1e9, "total_bets": st["total_bets"], "note": "found resolved on-chain"}
            print(f"{tag} already resolved {resolved[tag]}", flush=True)
            continue
        ready, tw, why = ready_margin(markets[tag]["twap_window"])
        print(f"  {tag} ready={ready} twap={tw} ({why})", flush=True)
        if ready:
            pg.resolve(burner, m, feed)
            st = decode_market(get_account(b58e(m)))
            resolved[tag] = {"outcome": "YES" if st["outcome"] == 1 else "NO", "resolved_twap": st["resolved_twap"] / PRICE_SCALE,
                             "local_twap": tw, "yes_pool_sol": st["yes_pool"] / 1e9, "no_pool_sol": st["no_pool"] / 1e9, "total_bets": st["total_bets"]}
            print(f"  {tag} RESOLVED {resolved[tag]['outcome']} TWAP ${resolved[tag]['resolved_twap']:.4f}", flush=True)
            for b in markets[tag]["bets"]:
                kp = pg.payer if b["bettor"] == b58e(pg.payer[1]) else burner
                before = get_balance(b["bettor"])
                pg.claim(kp, m, v, b["bet_id"])
                b["claim_delta_lamports_incl_fee"] = get_balance(b["bettor"]) - before
                print(f"    claim {b['side']} delta {b['claim_delta_lamports_incl_fee']}", flush=True)
    if len(resolved) == 2 and not perp["opened"]:
        ready, tw, why = ready_margin(120)
        print(f"  perp ready={ready} twap={tw} ({why}) payer_bal={get_balance(b58e(pg.payer[1]))/1e9}", flush=True)
        if ready and get_balance(b58e(pg.payer[1])) > 60_000_000:
            pg.open_perp(pg.payer, mP, vP, feed, RUN, 1, 30_000_000, 2)
            perp["opened"] = True; perp["entry_twap_local"] = tw; perp["opened_at"] = now
    if perp["opened"] and not perp["closed"] and now >= perp["opened_at"] + 60:
        before = get_balance(b58e(pg.payer[1]))
        pg.close_perp(pg.payer, mP, vP, feed, RUN)
        perp["closed"] = True
        perp["payer_balance_delta_close_lamports"] = get_balance(b58e(pg.payer[1])) - before
    if len(resolved) == 2 and perp["closed"]:
        break
    if now > t_start + 1200:
        print("TIMEOUT", flush=True); break
    guarded_push(pg, feed)
    time.sleep(20)

print("== judge market ==", flush=True)
sol2 = read_pyth("SOL/USD")
strikeJ = round(sol2["price"] * 2) / 2 if sol2["ok"] else 60.0
now = int(time.time())
mJ, vJ = pg.create_market(feed, RUN + 3, 0, f"SOL above ${strikeJ:.2f} in 2 hours? (Pyth TWAP)", now + 7200, 1_000_000_000, 300, strikeJ, True)
s1 = pg.init_stats(pg.payer, mJ); s2 = pg.init_stats(burner, mJ)
pg.place_bet(pg.payer, mJ, vJ, s1, RUN * 10 + 5, 1, 50_000_000)
pg.place_bet(burner, mJ, vJ, s2, RUN * 10 + 6, 2, 50_000_000)
guarded_push(pg, feed)

feed_state = decode_feed(get_account(b58e(feed)))
evidence = {
    "run_id": RUN, "note": "Completed via recover2.py after open_perp clock-skew TWAP failure (Custom 6020) interrupted resume_cycle.py; all txs below are confirmed signatures.",
    "program": b58e(pg.PROGRAM), "payer": b58e(pg.payer[1]), "burner": b58e(burner[1]),
    "prior_txs_from_interrupted_runs": [
        {"label": "init_feed id=20261208", "sig": "4ArsGaYZg3aGqdhqAyQFoDxsjpcfPvNExFtryR9Y3YJagYP9A5sQHRbHbmXkEoJNmxgK9cojpNs2dmj9jCWhixaB"},
        {"label": "push_price Pyth SOL/USD $59.8296", "sig": "RgxoPfod8G1yhguisNTp6kgHxh68J2ddxehYf8bGo5soy6RVfFSvyxj8rgbhDnL7NnnR59adWSGu9wwVzb389hR"},
        {"label": "create_market A id=1796739294", "sig": "26zzyohR8ZGsMz3osEiJNk92Aa27M1pjvrQRJ2eiesPDz6VeUhVKJHTaACMgaeLAKRsnY5FQvbAYCsLaEC9ZRbQD"},
        {"label": "create_market B id=1796739295", "sig": "4WLRvHT4URPpWq9oPAHMHdjdcUxn22QpLwbGZECiQ7CwQugeKEuaHDdeUKjXarKN2ZVwTbHofofoTTGyV7EtjfZP"},
        {"label": "create_market perp id=1796739296", "sig": "2QriaEtpwc4g5SrvHd4w86myNaAtCcfHPzNFbjebmitrH6rZspvPS4oYib8Wm8hhS9RqR4xxFrm4rRjMJ2xn3Nfs"},
        {"label": "create_market diagnostic id=999001 PDA Gu5nhmMA9GuFqamVjiFsLx6ztg4Att3T22N6Y6nHsxcu", "sig": "ZHYnUDzSFgD8xWDnif6ZLZxp5LCjbyN3FGR5HZJa8KDh1nR1Dnygsz7LhTtvzpsW1mK7DxWdTuUzMrrY8ZqxuDm"},
        {"label": "init_stats A payer", "sig": "2SnAk16xWjD9p9eY7AJYydMSWK8tA4So6BSXGkeVs4YKgg7qxE9cuSkRAQhHx5CCMAxjpP2dRxD9yEQMsjPNjJRF"},
        {"label": "init_stats A burner", "sig": "3qtCjTzwkSHctaRU2Vjxf56fWJUFByshtPXaiTtaFkJYc7AdefBEhoN5f8R52LsYSq5sBxnHD1YjmRaNCCgDbgSm"},
        {"label": "place_bet A YES 0.08", "sig": "vSaqp3XbxuaoqJVQxH1GJW13x2Hg9tJhvdQ6rM2ynWHyWni5U21o9wN9nQCF4W29HdMCLK2RBMED5EkWhoX9qNm"},
        {"label": "place_bet A NO 0.08", "sig": "3rXMUPMPzf5zbejAGyCndHQ9m5sfEyDoxF96Z1GSQYanx3WdEKLjCuR1Q8UUhMvewfpKsFHjEcFVCVtaMp1ZerCS"},
        {"label": "init_stats B payer", "sig": "3LzHyqoqVjFxJxoCKuUjnJgnvxG3c5iY4LFrQDduF2p7bxaFNjbiYhH28ngSn7YihgtWgBUDWLeqMhkKDhiSNyMe"},
        {"label": "init_stats B burner", "sig": "57frwyoupAsBfqTdJuNxvSKu8N62eFTDT7opLRB4AEKp3cxvtFkr8rhxdRb7ybLdpq9RHNYUAn7YGA2pFDfEkEz4"},
        {"label": "place_bet B YES 0.05", "sig": "634GjZftnCkamZvUX7tN8f84VVgSSKFke8wQxeYY23tG9h4wxEfD5Y9mYv1gejphEB2rmojg9v7zzR6uVnRz5i95"},
        {"label": "place_bet B NO 0.09", "sig": "pcQvYw3CqCz1zG1HsnA8nyLQbTWrvQMdK9S6aunpTPpAFu6RXcb88B8BgbFPXubURCy39GTZ1fvmKNEyxqywyx8"},
        {"label": "seed_vault perp 0.15 SOL", "sig": "4megDFbbQCYNrMJwbbrwrU3q8q5EKTfMG65Q8oRxLiP5fXUMqMjVDQPPm8EwMPomj7x9ZghKkaDLKzLq5kj8y6KK"},
        {"label": "push_price Pyth $59.7180", "sig": "2sVFN9tbMebBq7hEf5xYhXVmZAxGw5zMNqce754AsTJZe5qvpmaF2qVrBDEnHss9Yeb1Uc3Xic7RQotdDiBEVMaL"},
        {"label": "push_price Pyth $59.7335", "sig": "4egW1eCACmrtPNTL5GfwXB65buvByVYv8YqtSmeey2sD6tdUjBTrkUuLChkDVQrCVHKEiA8zAhp72PSzdbu7wxRJ"},
        {"label": "push_price Pyth $59.7330", "sig": "5VtikBqbQmfRN8LKW4U6kavFibbKN6MzQxUFTj1Zpc9yPhae69Hnzk93VnPNmLuMgT8UrnA48Nrhkw2hyUe98AKt"},
    ],
    "feed": {"pda": b58e(feed), "feed_id": 20261208,
             "pyth_source": "Pyth devnet push PriceUpdateV2 SOL/USD 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE",
             "onchain_prints": feed_state["prints"]},
    "markets": markets, "resolutions": resolved, "perp": perp,
    "judge_market": {"pda": b58e(mJ), "vault": b58e(vJ), "market_id": RUN + 3, "close": now + 7200, "twap_window": 300,
                     "strike": strikeJ, "above": True,
                     "resolve_cmd": f"python3 perpguard_pyth_keeper.py daemon 20 6 && python3 perpguard_pyth_keeper.py resolve {b58e(mJ)}"},
    "guard_log": pg.guard_log, "txs": pg.txs,
    "tx_count_ok_recover2": sum(1 for t in pg.txs if t["ok"]),
}
json.dump(evidence, open(os.path.join(KEEPER_DIR, "evidence.json"), "w"), indent=2)
print(f"EVIDENCE DONE txs_ok={evidence['tx_count_ok_recover2']}/{len(pg.txs)} judge={b58e(mJ)} resolutions={resolved}", flush=True)
