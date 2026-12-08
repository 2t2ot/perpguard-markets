# Smart TWAP — robust settlement math for the PerpGuard keeper

**Status: keeper-side layer, live tonight as print selection + pre-crank
cross-check. On-chain settlement still uses the program's plain TWAP
(`compute_twap` in `lib.rs`); on-chain trimmed TWAP is program-v2 roadmap.**
Module: `smart_twap.py` (stdlib, importable) · Backtest: `backtest_smart_twap.py`
→ `smart-twap-backtest.json` · Tests: `test_smart_twap.py` (**39 passed, 0 failed**).

## Why plain TWAP is not the end of the story

Tonight's guard-demo proved plain TWAP blunts a +40% spike (+3.32% settlement
lift, outcome unchanged — spike v2). It also proved the failure mode: in
attempt 1 the resolve landed ~36s after the spike, early fair prints aged out
of the 120s window, and plain TWAP settled at $67.66 — **crossing** the tight
$67.46 strike. Time-weighting gives a manipulated print influence proportional
to how long it stands; an attacker who times the crank buys influence with
seconds. Smart TWAP removes that lever: a print's influence should depend on
whether other prints agree with it, not only on how long it stands.

## The variants

All variants take the same print series `(ts, price)` and the same weighting
convention as on-chain (`dt_i = ts_{i+1} − ts_i`, last print weighted to
resolve time):

- **Plain mean** — unweighted average of print prices. The naive baseline.
- **Plain TWAP** — exact mirror of on-chain `compute_twap`, including its
  ≥3-prints / ≥½-window-span requirements (returns `None` where the program
  would revert `InsufficientPriceHistory`).
- **Trimmed TWAP** — drop the top and bottom decile of prints by price
  (at least 1 per side once n≥5, so a lone outlier is always trimmed; requires
  ≥3 survivors), then time-weight the survivors with weights recomputed among
  survivors — the trimmed print's interval reverts to the previous surviving
  print, so the attacker gains nothing by standing longer.
- **Weighted-median TWAP** — the price at which cumulative time-weight
  (prints sorted by price) crosses 50%. A spike holding 9% of the window's
  weight cannot move the median past the fair prints holding the other 91%.
  Works down to n=3, where trimming cannot act (see attempt-1 edge below).
- **Median** — plain median of print prices, for reference.

## Backtest — tonight's real series (Dec 8, 2026)

### A. Evening Pyth prints (16 real on-chain prints) + injected +40% outlier

Real series: `evidence.json → feed.onchain_prints` (SOL $59.65–$60.06).
Attack: one synthetic +40% print ($83.80) appended 20s after the last real
print, resolve at +30s. Labelled synthetic injection on a real series.

| Variant | Clean | Attacked | Move |
|---|---|---|---|
| Plain mean | $59.8500 | $61.2591 | **+2.35%** |
| Plain TWAP | $59.8208 | $60.1045 | +0.47% |
| Trimmed TWAP | $59.8180 | $59.8246 | **+0.01%** |
| Median | $59.8480 | $59.8530 | +0.01% |
| Weighted median | $59.8150 | $59.8150 | **+0.00%** |

Plain TWAP moves little here only because the outlier stands 10s of an 844s
span. The plain mean — what a naive aggregator computes — moves 2.35%. The
robust variants move ≤0.01% regardless of timing.

### B. Guard-demo spike v2 (real on-chain attack, keeper bypassed)

6 real fair Pyth prints + the real +40% spike print ($82.5973) that was pushed
on-chain tonight. Resolve at spike+10s (recomputed plain TWAP $61.1655 vs
on-chain settled $60.9574 — within 0.35%, the residual is exact crank timing).

| Variant | Clean (6 fair) | Attacked (7) | Move | Outcome vs $70.80 strike |
|---|---|---|---|---|
| Plain mean | $58.8886 | $62.2755 | **+5.75%** | NO → NO |
| Plain TWAP | $58.8887 | $61.1655 | **+3.87%** | NO → NO |
| Trimmed TWAP | $58.8915 | $58.8961 | **+0.01%** | NO → NO |
| Median | $58.8924 | $58.8958 | +0.01% | NO → NO |
| Weighted median | $58.8958 | $58.8958 | **+0.00%** | NO → NO |

### C. Guard-demo spike attempt 1 (the case plain TWAP lost)

4 fair prints + real +40% spike ($82.1269), resolve at spike+36s. On-chain,
the 120s window aged out the early fair prints and plain TWAP settled $67.6563,
crossing the $67.46 (1.15P) strike.

| Variant | Clean | Attacked | Move | Outcome vs $67.46 |
|---|---|---|---|---|
| Plain mean | $58.8369 | $63.4949 | +7.92% | NO → NO (full series) |
| Plain TWAP (full series) | $58.8647 | $64.3540 | +9.33% | NO → NO |
| Plain TWAP (120s window, as on-chain) | — | $67.8103 recomputed | — | **crosses** (on-chain: $67.6563) |
| Trimmed TWAP (full series) | $58.8647 | $58.8674 | +0.00% | NO → NO |
| Weighted median (120s window, 3 prints) | — | $58.9501 | — | **holds NO** |

**Honest edge:** inside attempt 1's 120s window only 3 prints survive, and
trimming needs ≥3 survivors *after* dropping — so trimmed TWAP cannot act
there. The weighted median can, and holds at $58.95. This is why the keeper
runs both, and why print *density* matters: the evening keeper's 20s warm-up
cadence (10 in-window prints at the judge-market resolve) keeps the window in
the regime where trimming works. Keeper-side print selection (below) is the
first line; robust variants are the second.

### D. Volatility-adaptive window

Realized vol σ = stdev of log returns, scaled to bps/min by the median print
gap. Recommendation: `W = clamp(120 × σ/15bps, 120, 600)`, snapped up to
{120, 180, 300, 450, 600}.

| Series | σ (bps/min) | Recommended window |
|---|---|---|
| B clean (calm fair prints) | 7.89 | **120s** |
| A clean (evening tape) | 18.12 | 180s |
| A attacked | 1,106.32 | **600s** |
| B attacked | 2,330.96 | **600s** |

Window sweep on series A + spike (plain-TWAP lift vs clean at same window):

| Window | Prints | Plain TWAP lift | Trimmed lift |
|---|---|---|---|
| 180s | 5 | +2.38% | +0.03% |
| 300s | 8 | +1.54% | +0.01% |
| 600s | 16 | **+0.69%** | +0.02% |

Lengthening the window dilutes a spike's time-weight monotonically; the
adaptive rule lengthens it exactly when measured vol says the tape is being
shaken. (A 120s window on series A holds <3 prints — the on-chain call would
revert — so the sweep starts at 180s.)

### E. Multi-source deviation halt + confidence cap

- **Deviation halt:** primary = Pyth push account (keeper G1–G8 read);
  secondary = Pyth Hermes latest price when the keyless path answers, else
  the keeper's rolling median of accepted prints. Deviation >1% of mid →
  `DEVIATION_HALT`, resolution pushes stop. Tonight: Hermes keyless read
  returned unavailable (consistent with the keeper's finding that Hermes
  requires a key since the Pyth Core cutover), so the rolling-median fallback
  is the live second source. Tests: aligned sources (+0.3%) proceed; injected
  +2% deviation halts; the real $82.5973 spike vs the fair median deviates
  33.51% and halts; a missing secondary degrades loudly without halting; a
  missing primary halts (fail-closed).
- **Confidence cap (G7 formalized):** prints with Pyth confidence >50 bps of
  price are rejected before any variant sees them. All 15 of tonight's SOL
  prints with logged confidence pass (max 4.02 bps); an injected 85 bps print
  is rejected. Cap is inclusive at exactly 50 bps.

## How it composes with on-chain TWAP (honest scope)

**Today (live):** settlement is the program's plain TWAP over prints the
keeper pushed. Smart TWAP strengthens the two keeper-side decisions around it:

1. **Print selection** — `select_prints_for_push` holds any candidate print
   that fails the confidence cap or would be trimmed out of the candidate set,
   logging the reason. This is G8's spike rejection generalized from "5% from
   rolling median" to a distribution-aware band, and it acts *before* a bad
   print can earn time-weight on-chain.
2. **Pre-crank cross-check** — before cranking `resolve_market`, the keeper
   computes `smart_twap_report`; if the robust variants disagree with plain
   TWAP by >1% (`robust_spread_pct`), or the deviation check halts, the crank
   waits and the keeper keeps pushing fair prints instead. Tonight's clean
   series shows 0.012% spread (no false alarms); the attacked series shows
   3.71%.

**Roadmap (not live):** moving trimmed/weighted-median computation *into*
`compute_twap` so settlement itself is robust even if a hostile feed authority
pushes raw prints (the guard-demo attack model). The 16-print ring buffer
makes this cheap on-chain (sort ≤16 values), but it is a program change
requiring redeploy + re-audit — program v2. Until then, a feed authority that
bypasses the keeper is bounded by plain TWAP + window length, exactly as
tonight's demo measured (+3.32% lift, outcome held at a 1.20P strike; crossed
at 1.15P with a short window and late crank).

## Run it

```bash
cd pyth-keeper
python3 backtest_smart_twap.py   # tables above + smart-twap-backtest.json
python3 test_smart_twap.py       # 39 passed, 0 failed
```
