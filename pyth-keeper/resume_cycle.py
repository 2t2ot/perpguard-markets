#!/usr/bin/env python3
"""Resume the Dec 8 Pyth cycle after a service restart killed it mid-run.
Markets A/B/perp were created (run_id 1796739294); this seeds, bets,
pushes Pyth prints, resolves, claims, and leaves a judge market live."""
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
# seed local print history from on-chain feed
fs = decode_feed(get_account(b58e(feed)))
pg.prints = list(fs["prints"])
print(f"feed prints on-chain: {pg.prints}", flush=True)
print(f"payer bal {get_balance(b58e(pg.payer[1]))/1e9} burner bal {get_balance(b58e(burner[1]))/1e9}", flush=True)

stA = decode_market(get_account(b58e(mA))); stB = decode_market(get_account(b58e(mB)))
print(f"A close {stA['close_time']} B close {stB['close_time']} now {int(time.time())}", flush=True)

# Bets first (closes are near), then seed perp vault
markets = {}
for tag, m, v, st, yes_amt, no_amt, yid, nid in [
    ("A", mA, vA, stA, 80_000_000, 80_000_000, RUN * 10 + 1, RUN * 10 + 2),
    ("B", mB, vB, stB, 50_000_000, 90_000_000, RUN * 10 + 3, RUN * 10 + 4)]:
    markets[tag] = {"pda": b58e(m), "vault": b58e(v), "market_id": st["market_id"], "close": st["close_time"],
                    "twap_window": st["twap_window"], "strike": st["threshold"] / PRICE_SCALE,
                    "above": bool(st["above"]), "question": st["question"], "bets": []}
    if int(time.time()) < st["close_time"] - 15:
        s1 = pg.init_stats(pg.payer, m); s2 = pg.init_stats(burner, m)
        pg.place_bet(pg.payer, m, v, s1, yid, 1, yes_amt)
        markets[tag]["bets"].append({"bettor": b58e(pg.payer[1]), "bet_id": yid, "side": "YES", "sol": yes_amt / 1e9})
        pg.place_bet(burner, m, v, s2, nid, 2, no_amt)
        markets[tag]["bets"].append({"bettor": b58e(burner[1]), "bet_id": nid, "side": "NO", "sol": no_amt / 1e9})
    else:
        print(f"market {tag}: betting window missed (now {int(time.time())} close {st['close_time']})", flush=True)

pg.seed_vault(mP, vP, 150_000_000)
perp = {"pda": b58e(mP), "vault": b58e(vP), "market_id": RUN + 2}
perp_done = {"opened": False, "closed": False}
resolved = {}
t_start = int(time.time())
print("== push loop ==", flush=True)
while True:
    now = int(time.time())
    if not perp_done["opened"]:
        ready, tw, why = twap_ready(pg.prints, now, 120)
        if ready:
            print(f"  perp pre-trade G9/G10 ready twap={tw:.4f} ({why})", flush=True)
            pg.open_perp(pg.payer, mP, vP, feed, RUN, 1, 60_000_000, 2)
            perp_done["opened"] = True; perp["entry_twap_local"] = tw; perp["opened_at"] = now
    if perp_done["opened"] and not perp_done["closed"] and now >= perp["opened_at"] + 80:
        before = get_balance(b58e(pg.payer[1]))
        pg.close_perp(pg.payer, mP, vP, feed, RUN)
        perp_done["closed"] = True
        perp["payer_balance_delta_close_lamports"] = get_balance(b58e(pg.payer[1])) - before
    for tag, m, v in [("A", mA, vA), ("B", mB, vB)]:
        info = markets[tag]
        if tag not in resolved and now >= info["close"] + 3:
            ready, tw, why = twap_ready(pg.prints, now, info["twap_window"])
            print(f"  market {tag} resolve check ready={ready} twap={tw} ({why})", flush=True)
            if ready:
                pg.resolve(burner, m, feed)
                st = decode_market(get_account(b58e(m)))
                resolved[tag] = {"outcome": "YES" if st["outcome"] == 1 else "NO",
                                 "resolved_twap": st["resolved_twap"] / PRICE_SCALE, "local_twap": tw,
                                 "yes_pool_sol": st["yes_pool"] / 1e9, "no_pool_sol": st["no_pool"] / 1e9,
                                 "total_bets": st["total_bets"]}
                print(f"  market {tag} RESOLVED {resolved[tag]['outcome']} on-chain TWAP ${resolved[tag]['resolved_twap']:.4f}", flush=True)
                for b in info["bets"]:
                    kp = pg.payer if b["bettor"] == b58e(pg.payer[1]) else burner
                    before = get_balance(b["bettor"])
                    pg.claim(kp, m, v, b["bet_id"])
                    b["claim_delta_lamports_incl_fee"] = get_balance(b["bettor"]) - before
                    print(f"    claim {b['side']} delta {b['claim_delta_lamports_incl_fee']}", flush=True)
    if len(resolved) == 2 and perp_done["closed"]:
        break
    if now > t_start + 900:
        print("TIMEOUT", flush=True); break
    guarded_push(pg, feed)
    if len(pg.prints) % 6 == 0:
        v = read_pyth("BTC/USD")
        pg.guard_log.append({"ts": int(time.time()), "feed": "BTC/USD", "ok": v["ok"], "rejects": v["rejects"],
                             **({"price": v["price"], "age_secs": v["age_secs"]} if "price" in v else {})})
        print(f"  BTC guard ok={v['ok']} {v['rejects']}", flush=True)
    time.sleep(20)

print("== judge market ==", flush=True)
sol2 = read_pyth("SOL/USD")
strikeJ = round(sol2["price"] * 2) / 2 if sol2["ok"] else 60.0
now = int(time.time())
mJ, vJ = pg.create_market(feed, RUN + 3, 0, f"SOL above ${strikeJ:.2f} in 2 hours? (Pyth TWAP)", now + 7200, 1_000_000_000, 300, strikeJ, True)
s1 = pg.init_stats(pg.payer, mJ); s2 = pg.init_stats(burner, mJ)
pg.place_bet(pg.payer, mJ, vJ, s1, RUN * 10 + 5, 1, 80_000_000)
pg.place_bet(burner, mJ, vJ, s2, RUN * 10 + 6, 2, 80_000_000)
guarded_push(pg, feed)

feed_state = decode_feed(get_account(b58e(feed)))
evidence = {
    "run_id": RUN, "resumed_after_service_restart": True,
    "program": b58e(pg.PROGRAM), "payer": b58e(pg.payer[1]), "burner": b58e(burner[1]),
    "prior_txs_from_interrupted_runs": [
        {"label": "init_feed id=20261208", "sig": "4ArsGaYZg3aGqdhqAyQFoDxsjpcfPvNExFtryR9Y3YJagYP9A5sQHRbHbmXkEoJNmxgK9cojpNs2dmj9jCWhixaB"},
        {"label": "push_price Pyth SOL/USD $59.8296", "sig": "RgxoPfod8G1yhguisNTp6kgHxh68J2ddxehYf8bGo5soy6RVfFSvyxj8rgbhDnL7NnnR59adWSGu9wwVzb389hR"},
        {"label": "create_market A id=1796739294", "sig": "26zzyohR8ZGsMz3osEiJNk92Aa27M1pjvrQRJ2eiesPDz6VeUhVKJHTaACMgaeLAKRsnY5FQvbAYCsLaEC9ZRbQD"},
        {"label": "create_market B id=1796739295", "sig": "4WLRvHT4URPpWq9oPAHMHdjdcUxn22QpLwbGZECiQ7CwQugeKEuaHDdeUKjXarKN2ZVwTbHofofoTTGyV7EtjfZP"},
        {"label": "create_market perp id=1796739296", "sig": "2QriaEtpwc4g5SrvHd4w86myNaAtCcfHPzNFbjebmitrH6rZspvPS4oYib8Wm8hhS9RqR4xxFrm4rRjMJ2xn3Nfs"},
        {"label": "create_market diagnostic id=999001 PDA Gu5nhmMA9GuFqamVjiFsLx6ztg4Att3T22N6Y6nHsxcu", "sig": "ZHYnUDzSFgD8xWDnif6ZLZxp5LCjbyN3FGR5HZJa8KDh1nR1Dnygsz7LhTtvzpsW1mK7DxWdTuUzMrrY8ZqxuDm"},
    ],
    "feed": {"pda": b58e(feed), "feed_id": 20261208,
             "pyth_source": "Pyth devnet push PriceUpdateV2 SOL/USD 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE",
             "onchain_prints": feed_state["prints"]},
    "markets": markets, "resolutions": resolved, "perp": perp,
    "judge_market": {"pda": b58e(mJ), "vault": b58e(vJ), "market_id": RUN + 3, "close": now + 7200, "twap_window": 300,
                     "strike": strikeJ, "above": True,
                     "resolve_cmd": f"python3 perpguard_pyth_keeper.py daemon 20 6 && python3 perpguard_pyth_keeper.py resolve {b58e(mJ)}"},
    "guard_log": pg.guard_log, "txs": pg.txs,
    "tx_count_ok_resume": sum(1 for t in pg.txs if t["ok"]),
}
json.dump(evidence, open(os.path.join(KEEPER_DIR, "evidence.json"), "w"), indent=2)
print(f"EVIDENCE DONE txs_ok={evidence['tx_count_ok_resume']}/{len(pg.txs)} judge={b58e(mJ)}", flush=True)
