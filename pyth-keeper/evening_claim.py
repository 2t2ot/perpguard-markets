#!/usr/bin/env python3
"""Claim our two judge-market bets after resolution; record deltas. Devnet only."""
import sys, time
sys.path.insert(0, "/home/hatch/workspace/hackathons/solana-perpguard/pyth-keeper")
import perpguard_pyth_keeper as K

MKT = "GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE"
pg = K.PG()
burner = K.get_burner(pg)
st = K.decode_market(K.get_account(MKT))
print(f"market state={st['state']} outcome={st['outcome']} twap=${st['resolved_twap']/K.PRICE_SCALE:.4f} "
      f"yes={st['yes_pool']/1e9} no={st['no_pool']/1e9} total_bets={st['total_bets']}", flush=True)
if st["state"] != 1:
    print("NOT RESOLVED — no claim attempted", flush=True); sys.exit(1)
m = K.b58d(MKT)
vault = pg.pda([b"vault", m])
for kp, bet_id, side in [(pg.payer, 17967392945, "YES"), (burner, 17967392946, "NO")]:
    before = K.get_balance(K.b58e(kp[1]))
    try:
        sig = pg.claim(kp, m, vault, bet_id)
        after = K.get_balance(K.b58e(kp[1]))
        print(f"CLAIM {side} bet_id={bet_id} by {K.b58e(kp[1])} sig={sig} delta_lamports={after-before}", flush=True)
    except Exception as e:
        print(f"CLAIM {side} bet_id={bet_id} FAILED: {e}", flush=True)
st2 = K.decode_market(K.get_account(MKT))
print(f"final: outcome={'YES' if st2['outcome']==1 else 'NO'} twap=${st2['resolved_twap']/K.PRICE_SCALE:.4f}", flush=True)
