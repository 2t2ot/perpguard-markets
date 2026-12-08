#!/usr/bin/env python3
"""Smart-TWAP tests — run: python3 test_smart_twap.py (exit 0 = all pass).

Covers: trimmed/median robustness vs plain mean/TWAP on tonight's real
series, volatility-adaptive window monotonicity + sweep, multi-source
deviation halt (injected deviating second source halts; aligned proceeds),
confidence-interval cap (G7 formalized), keeper print selection, and the
honest edge case where trimming cannot act (only 3 in-window prints) but
the weighted median still holds.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import smart_twap as st

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)

passed = failed = 0


def check(name, cond, detail=""):
    global passed, failed
    if cond:
        passed += 1
        print(f"PASS  {name}" + (f"  ({detail})" if detail else ""))
    else:
        failed += 1
        print(f"FAIL  {name}" + (f"  ({detail})" if detail else ""))


def move(new, old):
    return abs(new - old) / old * 100.0


keeper_ev = json.load(open(os.path.join(BASE, "pyth-keeper/evidence.json")))
guard_ev = json.load(open(os.path.join(BASE, "guard-demo/evidence.json")))

# ---------- B: real spike v2 series ----------
spike = guard_ev["proofs"]["spike"]
b_all = [(ts, pr) for ts, pr in spike["onchain_prints"]]
b_clean = b_all[:-1]
res_b = b_all[-1][0] + 10

check("B trimmed TWAP moves <1% under real +40% spike",
      move(st.trimmed_twap(b_all, res_b), st.trimmed_twap(b_clean, res_b)) < 1.0,
      f"{move(st.trimmed_twap(b_all, res_b), st.trimmed_twap(b_clean, res_b)):.3f}%")
check("B weighted-median TWAP moves <1% under real +40% spike",
      move(st.weighted_median_twap(b_all, res_b), st.weighted_median_twap(b_clean, res_b)) < 1.0,
      f"{move(st.weighted_median_twap(b_all, res_b), st.weighted_median_twap(b_clean, res_b)):.3f}%")
check("B median moves <1% under real +40% spike",
      move(st.median_price(b_all), st.median_price(b_clean)) < 1.0,
      f"{move(st.median_price(b_all), st.median_price(b_clean)):.3f}%")
check("B plain mean moves >3% (robust variants beat it by >3x)",
      move(st.plain_mean(b_all), st.plain_mean(b_clean)) > 3.0,
      f"mean {move(st.plain_mean(b_all), st.plain_mean(b_clean)):.2f}% vs trimmed "
      f"{move(st.trimmed_twap(b_all, res_b), st.trimmed_twap(b_clean, res_b)):.3f}%")
check("B plain TWAP moves >3% (time-weighting alone is not enough)",
      move(st.twap(b_all, res_b), st.twap(b_clean, res_b)) > 3.0,
      f"{move(st.twap(b_all, res_b), st.twap(b_clean, res_b)):.2f}%")
check("B recomputed plain TWAP matches on-chain settlement direction/magnitude",
      abs(st.twap(b_all, res_b) - spike["onchain_twap"]) / spike["onchain_twap"] < 0.01,
      f"recomputed ${st.twap(b_all, res_b):.4f} vs on-chain ${spike['onchain_twap']:.4f}")
check("B robust variants keep outcome NO vs $70.80 strike under attack",
      st.trimmed_twap(b_all, res_b) < spike["strike"] and
      st.weighted_median_twap(b_all, res_b) < spike["strike"])

# ---------- C: attempt 1 — plain TWAP crossed on-chain; robust variants hold ----------
att1 = guard_ev["proofs"]["spike_attempt1"]
c_all = [(ts, pr) for ts, pr in att1["onchain_prints"]]
c_clean = c_all[:-1]
res_c = c_all[-1][0] + 36
check("C trimmed TWAP (full series) stays below the $67.46 strike plain TWAP crossed",
      st.trimmed_twap(c_all, res_c) < att1["strike"],
      f"trimmed ${st.trimmed_twap(c_all, res_c):.4f} vs strike ${att1['strike']}")
check("C weighted median stays below strike",
      st.weighted_median_twap(c_all, res_c) < att1["strike"],
      f"${st.weighted_median_twap(c_all, res_c):.4f}")
# honest edge: inside the 120s on-chain window only 3 prints survive, so
# trimming (needs >=3 survivors after dropping) cannot act; weighted median can.
ws = res_c - 120
c_win = [p for p in c_all if p[0] >= ws]
check("C edge: 120s window holds only 3 prints (trimming cannot act)",
      len(c_win) == 3, f"{len(c_win)} prints in window")
check("C edge: windowed weighted median still holds below strike",
      st.weighted_median_twap(c_win, res_c) < att1["strike"],
      f"${st.weighted_median_twap(c_win, res_c):.4f}")
check("C edge: windowed plain TWAP reproduces the on-chain crossing",
      st.twap(c_all, res_c, window_secs=120) > att1["strike"],
      f"${st.twap(c_all, res_c, window_secs=120):.4f} vs on-chain ${att1['onchain_twap']:.4f}")

# ---------- A: evening series + injected outlier ----------
a_prints = [(ts, pr) for ts, pr in keeper_ev["feed"]["onchain_prints"]]
res_a = a_prints[-1][0] + 30
a_attacked = a_prints + [(a_prints[-1][0] + 20, round(a_prints[-1][1] * 1.40, 4))]
check("A trimmed TWAP moves <1% under injected +40% outlier",
      move(st.trimmed_twap(a_attacked, res_a), st.trimmed_twap(a_prints, res_a)) < 1.0,
      f"{move(st.trimmed_twap(a_attacked, res_a), st.trimmed_twap(a_prints, res_a)):.3f}%")
check("A plain mean moves >2% under same outlier",
      move(st.plain_mean(a_attacked), st.plain_mean(a_prints)) > 2.0,
      f"{move(st.plain_mean(a_attacked), st.plain_mean(a_prints)):.2f}%")
check("A clean series: robust variants agree with plain TWAP within 0.5% (no distortion)",
      move(st.trimmed_twap(a_prints, res_a), st.twap(a_prints, res_a)) < 0.5 and
      move(st.weighted_median_twap(a_prints, res_a), st.twap(a_prints, res_a)) < 0.5,
      f"trimmed {move(st.trimmed_twap(a_prints, res_a), st.twap(a_prints, res_a)):.3f}%, "
      f"wmed {move(st.weighted_median_twap(a_prints, res_a), st.twap(a_prints, res_a)):.3f}%")

# ---------- volatility-adaptive window ----------
rec_clean = st.recommend_window(a_prints)
rec_att = st.recommend_window(a_attacked)
check("vol: attacked series recommends a longer window than clean",
      rec_att["window_secs"] > rec_clean["window_secs"],
      f"clean {rec_clean['window_secs']}s (sigma {rec_clean['sigma_bps_per_min']}bps/min) "
      f"-> attacked {rec_att['window_secs']}s (sigma {rec_att['sigma_bps_per_min']}bps/min)")
check("vol: calm B series recommends base 120s window",
      st.recommend_window(b_clean)["window_secs"] == 120)
check("vol: window recommendation stays within [120, 600]",
      120 <= rec_clean["window_secs"] <= 600 and 120 <= rec_att["window_secs"] <= 600)
lifts = {}
for w in (180, 300, 600):
    cw = st.twap(a_prints, res_a, window_secs=w)
    aw = st.twap(a_attacked, res_a, window_secs=w)
    lifts[w] = move(aw, cw)
check("vol: spike lift shrinks as window lengthens (180 > 300 > 600)",
      lifts[180] > lifts[300] > lifts[600],
      " / ".join(f"{w}s:{lifts[w]:.2f}%" for w in (180, 300, 600)))
check("vol: adaptive 600s window cuts plain-TWAP spike lift below 1% on A",
      lifts[600] < 1.0, f"{lifts[600]:.2f}%")

# ---------- multi-source deviation halt ----------
fair = spike["fair_price_P"]
aligned = st.deviation_check(fair, fair * 1.003)
check("deviation: aligned sources (0.3%) proceed, no halt",
      aligned["halt"] is False and aligned["log"].startswith("DEVIATION_OK"))
injected = st.deviation_check(fair * 1.02, fair)
check("deviation: injected +2% second-source deviation HALTS",
      injected["halt"] is True and injected["log"].startswith("DEVIATION_HALT"),
      injected["log"])
spike_dev = st.deviation_check(spike["spike_price"], st.second_source_median(b_clean))
check("deviation: real spike print vs keeper-median second source HALTS",
      spike_dev["halt"] is True, f"deviation {spike_dev['deviation_pct']:.2f}%")
missing = st.deviation_check(fair, None)
check("deviation: missing second source degrades loudly, does not halt alone",
      missing["halt"] is False and missing["degraded"] is True)
check("deviation: missing primary halts (fail-closed)",
      st.deviation_check(None, fair)["halt"] is True)
check("deviation: threshold is configurable (2% dev passes at 3% threshold)",
      st.deviation_check(fair * 1.02, fair, threshold_pct=3.0)["halt"] is False)

# ---------- confidence-interval check (G7 formalized) ----------
check("confidence: tonight's real 3.84bps print passes",
      st.check_confidence(59.65, conf_bps=3.84)["ok"] is True)
check("confidence: 85bps print rejected at 50bps cap",
      st.check_confidence(59.65, conf_bps=85.0)["ok"] is False)
check("confidence: exactly 50bps passes (cap is inclusive)",
      st.check_confidence(59.65, conf_bps=50.0)["ok"] is True)
check("confidence: absolute-conf form agrees (conf=0.30 on $59.65 ~ 50.3bps rejects)",
      st.check_confidence(59.65, conf=0.30)["ok"] is False)
real_confs = [g["conf_bps"] for g in keeper_ev["guard_log"] if g.get("feed") == "SOL/USD" and "conf_bps" in g]
check("confidence: every real SOL print with logged confidence from tonight passes the cap",
      len(real_confs) >= 10 and all(st.check_confidence(59.0, conf_bps=c)["ok"] for c in real_confs),
      f"{len(real_confs)} prints, max {max(real_confs):.2f}bps")

# ---------- keeper print selection ----------
cand = [(1000 + i * 20, 59.0 + (i % 3) * 0.05, 3.0) for i in range(9)]
cand.append((1180, 59.0 * 1.40, 3.0))          # spike print
cand.append((1200, 59.10, 90.0))                # wide-confidence print
push, held = st.select_prints_for_push(cand)
held_prices = [p[1] for p, _ in held]
check("selection: spike print held from push",
      any(abs(pr - 59.0 * 1.40) < 0.01 for pr in held_prices),
      f"held={[round(x, 2) for x in held_prices]}")
check("selection: wide-confidence print held from push",
      any(abs(pr - 59.10) < 0.01 for pr in held_prices))
check("selection: fair prints all pushed",
      len(push) == 8, f"{len(push)} pushed, {len(held)} held")  # 9 fair - 1 trimmed low
check("selection: held prints carry reasons",
      all(reason for _, reason in held))

# ---------- report shape / edges ----------
rep = st.smart_twap_report(b_all, res_b)
check("report: robust spread flags the attack (plain TWAP pulled >3% from robust)",
      rep["robust_spread_pct"] > 3.0, f"{rep['robust_spread_pct']:.2f}%")
rep_clean = st.smart_twap_report(b_clean, res_b)
check("report: clean series robust spread <0.5% (no false alarm)",
      rep_clean["robust_spread_pct"] < 0.5, f"{rep_clean['robust_spread_pct']:.3f}%")
check("edge: twap with window reverts (None) below 3 in-window prints, mirroring on-chain",
      st.twap([(0, 100.0), (100, 100.0)], 240, window_secs=300) is None)
check("edge: empty series returns None variants, no crash",
      st.plain_mean([]) is None and st.trimmed_twap([], 0) is None and
      st.weighted_median_twap([], 0) is None)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
