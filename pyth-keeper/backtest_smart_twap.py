#!/usr/bin/env python3
"""Backtest smart-TWAP variants on tonight's real print series (Dec 8, 2026).

Series:
  A. Pyth keeper evening feed prints (pyth-keeper/evidence.json
     feed.onchain_prints, 16 real Pyth SOL/USD prints pushed on-chain).
     Clean, then clean + one injected +40% outlier print (labelled
     synthetic injection on a real series).
  B. Guard-demo spike v2 (guard-demo/evidence.json proofs.spike): 6 real
     fair Pyth prints + 1 real +40% spike print pushed on-chain. Baseline =
     the 6 fair prints; attacked = all 7. Resolve time = spike_ts + 10s
     (the on-chain resolve landed ~9s after the spike; on-chain TWAP
     $60.9574 implies ~8.7% spike time-weight).
  C. Guard-demo spike attempt 1 (proofs.spike_attempt1): 4 fair + spike;
     plain TWAP crossed the 1.15P strike on-chain. Shows what trimmed /
     median would have settled at.
  D. Volatility-adaptive window: window sweep (120/300/600s) on series A
     + injected spike — spike lift shrinks as the window lengthens; plus
     the vol-based recommendation on clean vs attacked series.

Writes smart-twap-backtest.json next to this script and prints tables.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import smart_twap as st

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)


def load_json(rel):
    with open(os.path.join(BASE, rel)) as f:
        return json.load(f)


def variants(prints, resolve_time):
    return {
        "plain_mean": st.plain_mean(prints),
        "plain_twap": st.twap(prints, resolve_time),
        "trimmed_twap": st.trimmed_twap(prints, resolve_time),
        "median": st.median_price(prints),
        "weighted_median": st.weighted_median_twap(prints, resolve_time),
    }


def pct_move(new, old):
    return (new - old) / old * 100.0


def table(title, clean, attacked, resolve_time, strike=None):
    print(f"\n== {title} ==")
    print(f"{'variant':<18} {'clean':>10} {'attacked':>10} {'move %':>9}" +
          (f"  vs strike ${strike:.2f}" if strike else ""))
    rows = {}
    for name in clean:
        mv = pct_move(attacked[name], clean[name])
        rows[name] = {"clean": clean[name], "attacked": attacked[name], "move_pct": mv}
        extra = ""
        if strike:
            extra = f"  clean={'YES' if clean[name] > strike else 'NO'} attacked={'YES' if attacked[name] > strike else 'NO'}"
        print(f"{name:<18} {clean[name]:>10.4f} {attacked[name]:>10.4f} {mv:>+8.2f}%{extra}")
    return rows


def main():
    keeper_ev = load_json("pyth-keeper/evidence.json")
    guard_ev = load_json("guard-demo/evidence.json")
    out = {}

    # --- A: real evening prints + injected +40% outlier ---
    prints_a = [(ts, pr) for ts, pr in keeper_ev["feed"]["onchain_prints"]]
    last_ts, last_pr = prints_a[-1]
    resolve_a = last_ts + 30
    spike_a = (last_ts + 20, round(last_pr * 1.40, 4))
    attacked_a = prints_a + [spike_a]
    out["A_evening_plus_injected_spike"] = table(
        "A. Evening Pyth prints (16 real) + injected +40% outlier "
        f"(${spike_a[1]:.2f} at +20s, resolve +30s)",
        variants(prints_a, resolve_a), variants(attacked_a, resolve_a), resolve_a)

    # --- B: guard-demo spike v2 (real on-chain attack) ---
    spike = guard_ev["proofs"]["spike"]
    prints_b_all = [(ts, pr) for ts, pr in spike["onchain_prints"]]
    prints_b_clean = prints_b_all[:-1]
    resolve_b = prints_b_all[-1][0] + 10
    out["B_spike_v2"] = table(
        "B. Guard-demo spike v2 (6 fair + real +40% spike $82.5973, "
        "resolve = spike+10s; on-chain plain TWAP settled $60.9574, strike $70.80)",
        variants(prints_b_clean, resolve_b), variants(prints_b_all, resolve_b),
        resolve_b, strike=spike["strike"])
    out["B_spike_v2"]["onchain_plain_twap"] = spike["onchain_twap"]
    out["B_spike_v2"]["local_plain_twap_recomputed"] = st.twap(prints_b_all, resolve_b)

    # --- C: spike attempt 1 (plain TWAP crossed a tight strike on-chain) ---
    att1 = guard_ev["proofs"]["spike_attempt1"]
    prints_c_all = [(ts, pr) for ts, pr in att1["onchain_prints"]]
    prints_c_clean = prints_c_all[:-1]
    resolve_c = prints_c_all[-1][0] + 36  # resolve landed ~36s after spike (evidence lesson)
    out["C_spike_attempt1"] = table(
        "C. Guard-demo spike attempt 1 (4 fair + real +40% spike $82.1269, "
        "resolve = spike+36s; on-chain plain TWAP $67.6563 crossed strike $67.46)",
        variants(prints_c_clean, resolve_c), variants(prints_c_all, resolve_c),
        resolve_c, strike=att1["strike"])
    out["C_spike_attempt1"]["onchain_plain_twap"] = att1["onchain_twap"]

    # --- D: volatility-adaptive window ---
    print("\n== D. Volatility-adaptive window (series A + injected spike) ==")
    rec_clean = st.recommend_window(prints_a)
    rec_attacked = st.recommend_window(attacked_a)
    rec_b_clean = st.recommend_window(prints_b_clean)
    rec_b_attacked = st.recommend_window(prints_b_all)
    for label, rec in [("A clean", rec_clean), ("A attacked", rec_attacked),
                       ("B clean", rec_b_clean), ("B attacked", rec_b_attacked)]:
        print(f"  {label:<12} sigma={rec['sigma_bps_per_min']:>8.2f} bps/min "
              f"-> window {rec['window_secs']}s (raw {rec['raw_secs']}s, "
              f"{rec['n_returns']} returns, median gap {rec['median_gap_secs']}s)")
    out["D_recommendations"] = {"A_clean": rec_clean, "A_attacked": rec_attacked,
                                "B_clean": rec_b_clean, "B_attacked": rec_b_attacked}

    print("\n  Window sweep on A+spike (plain TWAP lift vs clean TWAP at same window):")
    sweep = {}
    for w in (180, 300, 600):  # 120s window holds <3 prints on series A (on-chain would revert)
        clean_w = st.twap(prints_a, resolve_a, window_secs=w)
        att_w = st.twap(attacked_a, resolve_a, window_secs=w)
        trim_w = None
        # trimmed within window: filter then trim
        ws = resolve_a - w
        att_in = [p for p in attacked_a if p[0] >= ws]
        trim_w = st.trimmed_twap(att_in, resolve_a)
        lift = pct_move(att_w, clean_w) if clean_w and att_w else None
        trim_lift = pct_move(trim_w, clean_w) if clean_w and trim_w else None
        sweep[str(w)] = {"clean_twap": clean_w, "attacked_plain_twap": att_w,
                         "plain_lift_pct": lift, "attacked_trimmed_twap": trim_w,
                         "trimmed_lift_pct": trim_lift, "prints_in_window": len(att_in)}
        print(f"    window {w:>3}s ({len(att_in)} prints): clean ${clean_w:.4f}  "
              f"plain attacked ${att_w:.4f} ({lift:+.2f}%)  "
              f"trimmed attacked ${trim_w:.4f} ({trim_lift:+.2f}%)")
    out["D_window_sweep"] = sweep

    # --- E: deviation halt + confidence spot checks (full tests in test_smart_twap.py) ---
    print("\n== E. Deviation halt / confidence spot checks ==")
    fair = spike["fair_price_P"]
    dev_aligned = st.deviation_check(fair, fair * 1.003)
    dev_attack = st.deviation_check(spike["spike_price"], fair)
    print(f"  aligned sources (+0.3%): halt={dev_aligned['halt']}  {dev_aligned['log']}")
    print(f"  spike vs fair median:    halt={dev_attack['halt']}  {dev_attack['log']}")
    conf_ok = st.check_confidence(59.65, conf_bps=3.84)
    conf_bad = st.check_confidence(59.65, conf_bps=85.0)
    print(f"  confidence 3.84bps (tonight's real print): ok={conf_ok['ok']}")
    print(f"  confidence 85bps (injected wide):          ok={conf_bad['ok']} — {conf_bad['reason']}")
    out["E_spot_checks"] = {"deviation_aligned": dev_aligned, "deviation_attack": dev_attack,
                            "conf_ok": conf_ok, "conf_bad": conf_bad}

    # --- F: Hermes second-source live attempt (honest result either way) ---
    print("\n== F. Hermes second-source live attempt ==")
    hermes = st.fetch_hermes_price()
    if hermes is None:
        print("  Hermes keyless read: unavailable (None) — keeper falls back to "
              "rolling-median second source, as designed.")
    else:
        print(f"  Hermes keyless read: SOL/USD ${hermes:.4f}")
    out["F_hermes_price"] = hermes

    dest = os.path.join(HERE, "smart-twap-backtest.json")
    with open(dest, "w") as f:
        json.dump(out, f, indent=2)
    print(f"\nwrote {dest}")


if __name__ == "__main__":
    main()
