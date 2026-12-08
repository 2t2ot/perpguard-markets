<!-- Draft README section for repo/README.md — replaces the "demo keeper pushes prices" honest-limit line.
     Tx table filled from evidence.json (Dec 8 run, verified on-chain). -->

## Oracle architecture — Pyth-fed TWAP with guard rails

PerpGuard markets settle from Pyth, but never from a single print:

```
Pyth push feed (devnet PriceUpdateV2)          PerpGuard program (devnet)
  SOL/USD · ETH/USD · BTC/USD                    PriceFeed ring (16 prints)
        │  keeper polls, applies guards G1–G8          │  push_price (accepted prints only)
        └────────────────────────────────────────────► │
                                                         ├─ resolve_market: on-chain TWAP
                                                         │    (≥3 prints, ≥½ window) — anyone cranks
                                                         └─ perp open/close/liquidate: fresh TWAP (<180 s)
```

1. **Ingest guards (keeper, `pyth-keeper/perpguard_pyth_keeper.py`).** Every Pyth print must pass: receiver-program ownership + `PriceUpdateV2` discriminator, feed-id match, full verification (level 1), exponent ∈ [−18, 0], price > 0, age ≤ 180 s (the same bound the program enforces for perp trading), confidence ≤ 50 bps, and ≤5% deviation from the rolling median of accepted prints. A failing print is skipped and logged — never pushed, never guessed. (Full table: `pyth-keeper/GUARDS.md`.)
2. **TWAP settlement (on-chain).** `resolve_market` time-weights the accepted prints over the market's window and reverts unless ≥3 prints span ≥½ the window. A manipulated last-second print moves settlement by ~1% (test: $200 print vs $142.50 market → TWAP $143.70). Resolution is permissionless and there is no admin override in oracle mode.
3. **Pre-trade guards (on-chain).** Per-wallet caps (absolute + 30% side share), Clock-enforced betting cutoff, idempotent bet PDAs, parimutuel solvency, vault-backed perp notionals, 80% permissionless liquidation with a 1% keeper bounty.

Why push accounts instead of Hermes: Hermes requires an API key since the Pyth Core cutover (401 without one). The keeper reads Pyth's sponsored `PriceUpdateV2` push accounts directly from devnet RPC — no key, no off-chain trust, every input auditable on-chain.

**Live guard proof (Dec 8, 2026):** Pyth's BTC/USD devnet feed was ~47.7 hours stale during our run. The keeper rejected it on the staleness guard on every cycle while accepting fresh SOL/USD prints (age 0–8 s, ~3 bps confidence). See `pyth-keeper/evidence.json` → `guard_log`.

### Dec 8 Pyth cycle — verified on devnet

46 confirmed txs total (full table in `pyth-keeper/RUN-LOG.md`, raw data in `pyth-keeper/evidence.json`). Highlights:

| Step | Evidence |
|---|---|
| Feed | `Er6jDofrQyp15uGTixXPjJdNXjNDUdMUgZUb4kUVWUsv` — 16 Pyth prints on-chain (SOL $59.65–$60.06, Dec 8 14:23–14:36 UTC) |
| Market A (SOL above $60.00, 4 min) | PDA `6fAP5pWSxTW1ho1vQcbRTuJPj6c9Z7RcbwQL75U2MrpT` — resolved **NO**, on-chain TWAP $59.9887; NO winner claimed the 0.16 SOL pool. Resolve tx `5XyYELKfGMsFTH9249GAXVngUUqWkbpf359oytbixNUmiN3HgVtjoZ8Mo3Tozgt5YqNyz5aXa1Ssn1ZySegnEVAR` |
| Market B (SOL below $60.50, 7 min) | PDA `A4Y2FfgDST3Vp1dcWXrqjtH2rFzohGPZJsB8HVMS9TaZ` — resolved **YES**, TWAP $59.7359; YES winner claimed 0.14 SOL. Resolve tx `4Vpm6VgYYTvJwKuVfHKrDA6hC9BrekKEaCcqWjhGkciM9U9VhLSyG8xLk9cW95LpXMdN7xx9U7dhCr8bZj4JPdPW` |
| Perp-lite (long 2× at Pyth TWAP) | Open tx `qLAgRU5KwYsdJCP1W6GAncikmZSNRU8MKh1WdHVxbmj54i5BtpjRPPoTPHh7tYQsxJL8kAbfbDqaPir6QcsJS3p` (entry TWAP $59.8540), close tx `5pcLnrqqZPKMwt8WowBkJFhTBULYfaqPnGhYiL7TiwNQ21cJ5aLDTzkG39sW41vtbvpG8HFtHe6QYnDzs2PbTyc9` (margin + 26,470 lamports profit) |
| Judge market (live, 2 h) | PDA `GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE` — SOL above $60.00, closes 18:36 EET Dec 8, real bets both sides. Resolve: `python3 perpguard_pyth_keeper.py daemon 20 6 && python3 perpguard_pyth_keeper.py resolve GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE` |

Resolution was cranked by a non-authority wallet (permissionless proof). Run it yourself:

```bash
cd pyth-keeper
python3 perpguard_pyth_keeper.py read     # Pyth prices + guard verdicts (no txs)
python3 perpguard_pyth_keeper.py cycle    # full Pyth -> TWAP -> resolve -> claim cycle
python3 perpguard_pyth_keeper.py daemon 20 6   # keep a feed warm for a live market
python3 perpguard_pyth_keeper.py resolve <MARKET_PDA>   # crank a due market
```

### Updated honest limits (replace the old keeper bullet)

- Prices come from Pyth devnet push feeds via a single keeper tonight; production should run multiple keepers (anyone can push to their own feed / crank resolution) with Switchboard failover. The TWAP + guard logic is keeper-agnostic: a bad keeper can withhold prints but cannot move settlement beyond the TWAP's time-weight.
- Devnet Pyth prices are Pyth's devnet prints (SOL ≈ $59.8 on Dec 8) — settlement is devnet-only, as is everything here. No mainnet funds.
- Perp-lite remains pool-backed (vault is counterparty), not an order book; funding rates and partial liquidations are future work.
- Attested-mode markets still trust their authority; oracle mode is the trustless path.
