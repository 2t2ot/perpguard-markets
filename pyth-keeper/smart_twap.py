#!/usr/bin/env python3
"""PerpGuard smart-TWAP layer — keeper-side print selection + robust TWAP variants.

Additive module: the hardened keeper (`perpguard_pyth_keeper.py`, guards G1-G8)
can import this to (a) decide which prints to push, (b) compute robust TWAP
variants for its pre-crank sanity check, and (c) halt resolution pushes when
two price sources disagree. It does not replace any G1-G8 guard and it does
not change on-chain settlement: the program's `compute_twap` still settles
markets today. What this layer adds, honestly scoped:

  1. Trimmed / median TWAP variants. The plain time-weighted mean gives a
     manipulated print weight proportional to how long it stands. A trimmed
     TWAP (drop the top/bottom decile of prints by price, then time-weight
     the rest) and a time-weighted median give a single +40% outlier ~zero
     influence. Backtested on tonight's real print series in
     `backtest_smart_twap.py` / `SMART-TWAP.md`: the +40% spike moves
     trimmed/median TWAP <1% while the plain mean moves several percent.
     Keeper-side use today: print selection (a print that would be trimmed
     out of the trailing window is held, not pushed) + a robust pre-crank
     cross-check. On-chain trimmed TWAP is roadmap (program v2), not live.

  2. Volatility-adaptive window. Realized vol is measured from log returns
     of the print series; the recommended TWAP window grows with vol
     (120s calm -> 600s turbulent) so a spike's time-weight shrinks exactly
     when spikes are likeliest. Keeper-side use today: choose how long to
     warm the feed before cranking and which window to sanity-check
     against; market `twap_window_secs` is fixed at creation on-chain.

  3. Multi-source deviation halt. Primary = Pyth SOL/USD push account
     (keeper G1-G8 read). Secondary = Pyth Hermes latest price if the
     keyless path answers, else the keeper's rolling median of accepted
     prints. If the two deviate by more than the threshold (default 1%),
     resolution pushes HALT and `DEVIATION_HALT` is logged: settling on a
     price two sources disagree about is worse than settling late.

  4. Confidence-interval check (formalizes keeper guard G7): a print whose
     Pyth confidence width exceeds the cap (default 50 bps of price) is
     rejected before it can enter any TWAP variant.

Stdlib only. Importable; no network on import. `fetch_hermes_price` is the
only network call and returns None on any failure (caller falls back).
"""
import json
import math
import statistics
import urllib.request

# --- defaults (mirror keeper constants where they overlap) ---
MAX_CONF_BPS = 50.0          # keeper G7
DEVIATION_THRESHOLD_PCT = 1.0
TRIM_FRAC = 0.10             # drop top/bottom decile by price
BASE_WINDOW_SECS = 120
MAX_WINDOW_SECS = 600
SIGMA_REF_BPS_PER_MIN = 15.0  # vol at/below which the base window suffices

SOL_USD_FEED_ID = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d"


# ---------------------------------------------------------------------------
# print helpers. A print is (ts:int, price:float) or (ts, price, conf_bps).
# ---------------------------------------------------------------------------

def _ts_price(p):
    return p[0], p[1]


def _weights(prints, resolve_time):
    """On-chain weighting: dt_i = ts_{i+1} - ts_i; last print dt to resolve_time."""
    out = []
    n = len(prints)
    for i in range(n):
        ts, _ = _ts_price(prints[i])
        nxt = _ts_price(prints[i + 1])[0] if i + 1 < n else resolve_time
        out.append(max(0, nxt - ts))
    return out


def plain_mean(prints):
    """Unweighted arithmetic mean of print prices (the naive baseline)."""
    if not prints:
        return None
    return sum(_ts_price(p)[1] for p in prints) / len(prints)


def twap(prints, resolve_time, window_secs=None):
    """Mirror of on-chain compute_twap (lib.rs): time-weighted mean over the
    trailing window; requires >=3 in-window prints spanning >= window/2 when
    a window is given. Returns None when the on-chain call would revert."""
    if not prints:
        return None
    pts = sorted(prints, key=lambda p: _ts_price(p)[0])
    if window_secs is not None:
        ws = resolve_time - window_secs
        pts = [p for p in pts if _ts_price(p)[0] >= ws]
        if len(pts) < 3:
            return None
        if resolve_time - _ts_price(pts[0])[0] < window_secs / 2:
            return None
    w = _weights(pts, resolve_time)
    total_dt = sum(w)
    if total_dt <= 0:
        return None
    return sum(_ts_price(p)[1] * dt for p, dt in zip(pts, w)) / total_dt


def trimmed_twap(prints, resolve_time, trim_frac=TRIM_FRAC):
    """Trimmed TWAP: drop the top and bottom `trim_frac` of prints by price
    (at least 1 per side once n>=5, so a lone outlier is always trimmed),
    then time-weight the survivors with weights recomputed among survivors
    (the trimmed print's interval reverts to the previous surviving print).
    Falls back to plain TWAP when there are too few prints to trim."""
    if not prints:
        return None
    pts = sorted(prints, key=lambda p: _ts_price(p)[0])
    n = len(pts)
    k = int(math.floor(trim_frac * n))
    if n >= 5:
        k = max(k, 1)
    if k == 0 or n - 2 * k < 3:
        return twap(pts, resolve_time)
    by_price = sorted(pts, key=lambda p: _ts_price(p)[1])
    dropped = set(id(p) for p in by_price[:k]) | set(id(p) for p in by_price[n - k:])
    kept = [p for p in pts if id(p) not in dropped]
    return twap(kept, resolve_time)


def median_price(prints):
    if not prints:
        return None
    return statistics.median(_ts_price(p)[1] for p in prints)


def weighted_median_twap(prints, resolve_time):
    """Time-weighted median: the price at which cumulative time-weight
    (prints sorted by price) crosses 50%. A spike standing for 9% of the
    window cannot move it past the fair prints that hold the other 91%."""
    if not prints:
        return None
    pts = sorted(prints, key=lambda p: _ts_price(p)[0])
    w = _weights(pts, resolve_time)
    pairs = sorted((_ts_price(p)[1], dt) for p, dt in zip(pts, w))
    total = sum(dt for _, dt in pairs)
    if total <= 0:
        return median_price(pts)
    acc = 0
    for price, dt in pairs:
        acc += dt
        if acc >= total / 2:
            return price
    return pairs[-1][0]


# ---------------------------------------------------------------------------
# volatility-adaptive window
# ---------------------------------------------------------------------------

def realized_vol(prints):
    """Realized vol from log returns. Returns dict with per-print stdev,
    per-minute stdev (scaled by median print gap), and return count."""
    pts = sorted(prints, key=lambda p: _ts_price(p)[0])
    if len(pts) < 3:
        return {"n_returns": 0, "sigma_per_print": 0.0, "sigma_bps_per_min": 0.0,
                "median_gap_secs": None}
    rets = []
    gaps = []
    for i in range(1, len(pts)):
        p0, p1 = _ts_price(pts[i - 1])[1], _ts_price(pts[i])[1]
        if p0 > 0 and p1 > 0:
            rets.append(math.log(p1 / p0))
        gaps.append(_ts_price(pts[i])[0] - _ts_price(pts[i - 1])[0])
    sigma = statistics.pstdev(rets) if len(rets) >= 2 else 0.0
    gap = statistics.median(gaps) if gaps else 60
    sigma_min = sigma * math.sqrt(60.0 / gap) if gap > 0 else sigma
    return {"n_returns": len(rets), "sigma_per_print": sigma,
            "sigma_bps_per_min": sigma_min * 10000.0, "median_gap_secs": gap}


def recommend_window(prints, base_secs=BASE_WINDOW_SECS, max_secs=MAX_WINDOW_SECS,
                     sigma_ref_bps_per_min=SIGMA_REF_BPS_PER_MIN):
    """W = clamp(base * sigma/sigma_ref, base, max), snapped up to the
    ladder {120, 180, 300, 450, 600}. Calm tape -> short window (fast
    settlement, little to gain from waiting); turbulent tape -> long
    window (a spike must stand ~5x longer to earn the same weight)."""
    vol = realized_vol(prints)
    sigma = vol["sigma_bps_per_min"]
    raw = base_secs * max(1.0, sigma / sigma_ref_bps_per_min)
    raw = min(raw, max_secs)
    ladder = [120, 180, 300, 450, 600]
    snapped = next((w for w in ladder if w >= raw), max_secs)
    return {"window_secs": snapped, "raw_secs": round(raw, 1),
            "sigma_bps_per_min": round(sigma, 2),
            "n_returns": vol["n_returns"], "median_gap_secs": vol["median_gap_secs"]}


# ---------------------------------------------------------------------------
# confidence-interval check (formalizes keeper G7)
# ---------------------------------------------------------------------------

def check_confidence(price, conf_bps=None, conf=None, cap_bps=MAX_CONF_BPS):
    """Reject a print whose Pyth confidence width exceeds cap_bps of price.
    Pass either conf_bps directly or conf (absolute, same units as price)."""
    if price is None or price <= 0:
        return {"ok": False, "conf_bps": None, "reason": "non-positive price"}
    if conf_bps is None:
        if conf is None:
            return {"ok": False, "conf_bps": None, "reason": "no confidence supplied"}
        conf_bps = conf * 10000.0 / price
    ok = conf_bps <= cap_bps
    return {"ok": ok, "conf_bps": conf_bps,
            "reason": "within cap" if ok else f"confidence {conf_bps:.1f}bps > cap {cap_bps:.0f}bps (G7)"}


def filter_by_confidence(prints, cap_bps=MAX_CONF_BPS):
    """Prints may carry conf_bps as a 3rd element. Returns (kept, rejected)
    where rejected entries carry the G7 reason. Prints without confidence
    data are kept but flagged in `unrated` count by the caller if needed."""
    kept, rejected = [], []
    for p in prints:
        if len(p) >= 3 and p[2] is not None:
            v = check_confidence(p[1], conf_bps=p[2], cap_bps=cap_bps)
            if not v["ok"]:
                rejected.append((p, v["reason"]))
                continue
        kept.append(p)
    return kept, rejected


# ---------------------------------------------------------------------------
# multi-source deviation halt
# ---------------------------------------------------------------------------

def deviation_check(primary_price, secondary_price, threshold_pct=DEVIATION_THRESHOLD_PCT,
                    primary_name="pyth-push", secondary_name="second-source"):
    """Halt when two sources disagree by more than threshold_pct (of mid).
    A missing secondary source does NOT halt by itself (the keeper's G1-G8
    read remains the primary defense) but is reported as `degraded` so the
    operator sees the halt layer is running on one source."""
    if primary_price is None or primary_price <= 0:
        return {"halt": True, "deviation_pct": None, "degraded": False,
                "log": "DEVIATION_HALT primary source missing/non-positive"}
    if secondary_price is None or secondary_price <= 0:
        return {"halt": False, "deviation_pct": None, "degraded": True,
                "log": f"DEVIATION_CHECK degraded: {secondary_name} unavailable, "
                       f"proceeding on {primary_name} alone"}
    mid = (primary_price + secondary_price) / 2.0
    dev = abs(primary_price - secondary_price) / mid * 100.0
    halt = dev > threshold_pct
    if halt:
        log = (f"DEVIATION_HALT {primary_name}=${primary_price:.4f} "
               f"{secondary_name}=${secondary_price:.4f} deviation={dev:.2f}% "
               f"> threshold={threshold_pct:.2f}% — resolution pushes halted")
    else:
        log = (f"DEVIATION_OK {primary_name}=${primary_price:.4f} "
               f"{secondary_name}=${secondary_price:.4f} deviation={dev:.2f}% "
               f"<= threshold={threshold_pct:.2f}%")
    return {"halt": halt, "deviation_pct": dev, "degraded": False, "log": log}


def second_source_median(prints, last_n=8):
    """Fallback second source: rolling median of the keeper's accepted
    prints (same statistic G8 uses). Independent of the candidate print
    itself, so a manipulated fresh print deviates from it immediately."""
    if not prints:
        return None
    pts = sorted(prints, key=lambda p: _ts_price(p)[0])
    return statistics.median(_ts_price(p)[1] for p in pts[-last_n:])


def fetch_hermes_price(feed_id_hex=SOL_USD_FEED_ID, timeout=10):
    """Best-effort keyless Hermes latest-price read. Returns float price or
    None on any failure (Hermes has required an API key since the Pyth Core
    cutover in some deployments; the keeper therefore treats this as an
    opportunistic second source, never a dependency)."""
    url = (f"https://hermes.pyth.network/v2/updates/price/latest"
           f"?ids[]={feed_id_hex}")
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = json.loads(r.read().decode())
        parsed = body["parsed"][0]["price"]
        return int(parsed["price"]) * (10 ** int(parsed["expo"]))
    except Exception:
        return None


# ---------------------------------------------------------------------------
# keeper-side print selection + combined report
# ---------------------------------------------------------------------------

def select_prints_for_push(candidate_prints, cap_bps=MAX_CONF_BPS, trim_frac=TRIM_FRAC):
    """Keeper-side print selection: drop prints failing the confidence cap,
    then hold any print that trimmed-TWAP would trim out of the candidate
    set (top/bottom decile by price). Held prints are logged with reasons,
    never silently dropped. Returns (push_list, held_list)."""
    kept, rejected = filter_by_confidence(candidate_prints, cap_bps=cap_bps)
    held = [(p, f"confidence: {reason}") for p, reason in rejected]
    n = len(kept)
    k = int(math.floor(trim_frac * n))
    if n >= 5:
        k = max(k, 1)
    if k and n - 2 * k >= 3:
        by_price = sorted(kept, key=lambda p: _ts_price(p)[1])
        trim_ids = set(id(p) for p in by_price[:k]) | set(id(p) for p in by_price[n - k:])
        push = []
        for p in kept:
            if id(p) in trim_ids:
                held.append((p, "trimmed outlier (outside decile band) — held from push"))
            else:
                push.append(p)
        kept = push
    return kept, held


def smart_twap_report(prints, resolve_time):
    """All variants side by side, for the keeper's pre-crank sanity check
    and for backtests. `spread_pct` = max disagreement between the robust
    variants and plain TWAP — a large spread means the plain TWAP is being
    pulled by prints the robust variants reject."""
    plain_t = twap(prints, resolve_time)
    trim_t = trimmed_twap(prints, resolve_time)
    wmed_t = weighted_median_twap(prints, resolve_time)
    rec = recommend_window(prints)
    spread = None
    if plain_t:
        robust = [x for x in (trim_t, wmed_t) if x]
        if robust:
            spread = max(abs(x - plain_t) / plain_t * 100.0 for x in robust)
    return {
        "n_prints": len(prints),
        "resolve_time": resolve_time,
        "plain_mean": plain_mean(prints),
        "plain_twap": plain_t,
        "trimmed_twap": trim_t,
        "median": median_price(prints),
        "weighted_median_twap": wmed_t,
        "robust_spread_pct": spread,
        "recommended_window": rec,
    }
