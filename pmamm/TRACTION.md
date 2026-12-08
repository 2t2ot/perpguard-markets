# PerpGuard × PREDICT pm-AMM — Traction (Solana devnet)

Generated 2026-12-08T19:02:13.420796Z by `node metrics.cjs && node gen-docs.cjs`. **Devnet only — all funds are test assets with no real value.** Every number below is computed from confirmed on-chain transactions; every signature links to Solana Explorer (devnet).

## Headline numbers

| Metric | Value |
|---|---|
| pm-AMM program | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Collateral (PerpGuard test-USDC) | `3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR` |
| Canonical mUSDC mint | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (faucet daily-capped Dec 8; see Canonical section) |
| Markets created | 19 (13 still open & tradeable) |
| Swaps executed (verified on-chain) | 95 (63 YES-side, 32 NO-side, incl. 2 sells) |
| Swap volume | 1440.44 test-USDC |
| Protocol DAO fees earned (1% of volume) | 14.404416 test-USDC |
| **PerpGuard creator fees earned (1% of volume)** | **14.404417 test-USDC** |
| Distinct trading wallets (ours) | 9 (1 creator + 8 traders) |
| External wallets (not ours) | 0 — 0 txs, 0 test-USDC volume |
| Markets resolved | 6 (TWAP oracle feeder) |
| Winnings claims paid | 16 |
| LP residual claims | 6 |
| Full lifecycles completed (create→trade→resolve→claim) | 6 |
| Commitment vaults | 1 created, 5 commits, 1 launched |
| Group markets | 1 (3 legs attached) |
| redeemPair | 1 |
| Total recorded confirmed actions | 192 |

Fees are measured from pre/post token-balance deltas of the DAO account (`4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph`) and the PerpGuard creator account in each swap transaction — the 2% pm-AMM swap fee splitting 50/50, verified to the micro-unit (DAO 14.404416 vs creator 14.404417 on 1440.44 volume).

## Markets

| Key | Question | Category | State | Ends (UTC) | Market account |
|---|---|---|---|---|---|
| S1 | SOL above $59.99 in 25m? PerpGuard | crypto (oracle-resolved) | resolved NO | 2026-12-08 14:51 | [`E3MyauQH7PXCV7GUSNae69u6YrHxb7qb5vsKNuxTrViM`](https://explorer.solana.com/address/E3MyauQH7PXCV7GUSNae69u6YrHxb7qb5vsKNuxTrViM?cluster=devnet) |
| S2 | BTC above $47410.99 in 25m? PerpGuard | crypto (oracle-resolved) | resolved NO | 2026-12-08 14:52 | [`FyFrJCqZp5r61UD8oEUzuHupED4iRPEBgwcPQ7ucigzp`](https://explorer.solana.com/address/FyFrJCqZp5r61UD8oEUzuHupED4iRPEBgwcPQ7ucigzp?cluster=devnet) |
| S3 | ETH above $1459.87 in 25m? PerpGuard | crypto (oracle-resolved) | resolved NO | 2026-12-08 14:52 | [`EUiY9MPgteHzxWAzzvvuuC4qSyZP741Yk9Pq6gYp1fys`](https://explorer.solana.com/address/EUiY9MPgteHzxWAzzvvuuC4qSyZP741Yk9Pq6gYp1fys?cluster=devnet) |
| S4 | SOL below $59.39 in 25m? PerpGuard | crypto (oracle-resolved) | resolved YES | 2026-12-08 14:52 | [`5Sw7XnRJxyCWm5Nq1FK23fbvqMbeAHZPF2PehSampXKS`](https://explorer.solana.com/address/5Sw7XnRJxyCWm5Nq1FK23fbvqMbeAHZPF2PehSampXKS?cluster=devnet) |
| S5 | BTC above $48456.12 in 25m? PerpGuard | crypto (oracle-resolved) | resolved NO | 2026-12-08 14:52 | [`HPZmrFtrMNWi1MnJifMPq5dM8LmMa1iE1S7iqEMMqwW`](https://explorer.solana.com/address/HPZmrFtrMNWi1MnJifMPq5dM8LmMa1iE1S7iqEMMqwW?cluster=devnet) |
| S6 | ETH below $1430.97 in 25m? PerpGuard | crypto (oracle-resolved) | resolved YES | 2026-12-08 14:52 | [`wUkZcgPU2ENv6zrf4ECFjPEJaTUjNRhaNPqUhbeMV1N`](https://explorer.solana.com/address/wUkZcgPU2ENv6zrf4ECFjPEJaTUjNRhaNPqUhbeMV1N?cluster=devnet) |
| L1 | SOL above $250 by Dec 15? PerpGuard | crypto/tech | OPEN | 2026-12-11 14:34 | [`C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj`](https://explorer.solana.com/address/C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj?cluster=devnet) |
| L2 | BTC above $120k by Dec 15? PerpGuard | crypto/tech | OPEN | 2026-12-11 14:34 | [`EMf1ADeHjjjzgWvDsFEi7ehcrU2fwLXpiDtwyxst3X7E`](https://explorer.solana.com/address/EMf1ADeHjjjzgWvDsFEi7ehcrU2fwLXpiDtwyxst3X7E?cluster=devnet) |
| L3 | Will the Lakers win their next game? | sports | OPEN | 2026-12-11 14:35 | [`BX2Zv56Pe9LKvV8L9NZRZ8HjQ76xXAxB5eBZytsujNjT`](https://explorer.solana.com/address/BX2Zv56Pe9LKvV8L9NZRZ8HjQ76xXAxB5eBZytsujNjT?cluster=devnet) |
| L4 | Will GPT-6 be announced by Dec 31? | crypto/tech | OPEN | 2026-12-11 14:35 | [`A5UXEsuysxALCnrK1BBwimHJb98dVE2dbMWuQKoXr6pe`](https://explorer.solana.com/address/A5UXEsuysxALCnrK1BBwimHJb98dVE2dbMWuQKoXr6pe?cluster=devnet) |
| L5 | Solana ETF Dec inflows above $1B? | crypto/tech | OPEN | 2026-12-11 14:35 | [`4sq2SuQjFw5bcMCQaPYHv12pLg7bPw7XQmCozxpjiGLj`](https://explorer.solana.com/address/4sq2SuQjFw5bcMCQaPYHv12pLg7bPw7XQmCozxpjiGLj?cluster=devnet) |
| L6 | Will the Chiefs win their next game? | sports | OPEN | 2026-12-11 14:35 | [`EFehWqYoCPzsjw3PXDGqCnKHhAfYkrbY3Nc2atAwZthW`](https://explorer.solana.com/address/EFehWqYoCPzsjw3PXDGqCnKHhAfYkrbY3Nc2atAwZthW?cluster=devnet) |
| G1 | SOL below $200 Dec 15 | group leg | OPEN | 2026-12-11 14:38 | [`3Kbv9nbsYnL2r87RWf1Q64jmkqxTYLkj44CgULzcNDqf`](https://explorer.solana.com/address/3Kbv9nbsYnL2r87RWf1Q64jmkqxTYLkj44CgULzcNDqf?cluster=devnet) |
| G2 | SOL $200-$250 Dec 15 | group leg | OPEN | 2026-12-11 14:38 | [`ShWe2s5yCZbDiLxXXhMtJzaJhtW55hH6P3R8PhgTcm2`](https://explorer.solana.com/address/ShWe2s5yCZbDiLxXXhMtJzaJhtW55hH6P3R8PhgTcm2?cluster=devnet) |
| G3 | SOL above $250 Dec 15 | group leg | OPEN | 2026-12-11 14:38 | [`GZ8jDAW2oAeeC2j5ShpegERLPskPoCyhdbTZW4QFy1xt`](https://explorer.solana.com/address/GZ8jDAW2oAeeC2j5ShpegERLPskPoCyhdbTZW4QFy1xt?cluster=devnet) |
| V1 | vault-launched | commitment-vault launch | OPEN | 2026-12-09 14:46 | [`FsqaKsuFsTrFbev2C7JnxE87t9N4jmTpUYArGSSctj6p`](https://explorer.solana.com/address/FsqaKsuFsTrFbev2C7JnxE87t9N4jmTpUYArGSSctj6p?cluster=devnet) |
| J1 | SOL above $100 by Dec 15? PerpGuard | judging window | OPEN | 2026-12-15 15:31 | [`AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau`](https://explorer.solana.com/address/AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau?cluster=devnet) |
| J2 | BTC above $90k by Dec 15? PerpGuard | judging window | OPEN | 2026-12-15 15:31 | [`B7gBLEErM9YGPNBYrYw6daATRmLwxw6pptZFpxjpafnQ`](https://explorer.solana.com/address/B7gBLEErM9YGPNBYrYw6daATRmLwxw6pptZFpxjpafnQ?cluster=devnet) |
| J3 | Will PerpGuard win PREDICT track? | judging window | OPEN | 2026-12-15 15:31 | [`4FCqWBQBNmJbnqJR71efqvQM1f93DQLShP1J1Uyac3Qe`](https://explorer.solana.com/address/4FCqWBQBNmJbnqJR71efqvQM1f93DQLShP1J1Uyac3Qe?cluster=devnet) |

Judging-window markets J1–J3 (7-day duration, created Dec 8) remain open and tradeable through Dec 15 so judges can trade live. L1–L6 and group legs G1–G3 run to Dec 11; V1 (vault-launched) to Dec 9.

## Oracle resolutions (TWAP feeder)

Strikes were set from live spot at creation; at expiry the feeder sampled spot 3× over ~40s (CoinGecko) and resolved against the average. Recompute any outcome from the samples:

| Market | Asset | Strike | Rule | TWAP | Samples | Outcome | Resolve tx |
|---|---|---|---|---|---|---|---|
| S1 | SOL | 59.99 | above | 59.21 | 59.21, 59.21, 59.22 | NO | [tx](https://explorer.solana.com/tx/57iTamdvQ98QvsXmNdGyDMBTDMbbpbEfAe5J44L6NFbzXcyhriRZc3nMzHJh77yUmDNuPRyMv8VuZ4YxV3CnKCC5?cluster=devnet) |
| S2 | BTC | 47410.99 | above | 46857.33 | 46905.00, 46905.00, 46762.00 | NO | [tx](https://explorer.solana.com/tx/2rxXixH5p4NnzLnxhxc9pmjBYVJYFDTTVLfvfU9GYNSUkvbuBL5wTiVpgdyYrXy2iGL9wRbkmoPbqUQSp1YMSXk4?cluster=devnet) |
| S3 | ETH | 1459.87 | above | 1423.31 | 1423.98, 1422.98, 1422.98 | NO | [tx](https://explorer.solana.com/tx/3BHhVmWWY6ADxL3aiJTa9MZrQxFYNMW7YSoJbgX9rde2SyUEEWnLVtmxuKriCWMjxie4y65wnz3o9oJJEyWgXRbx?cluster=devnet) |
| S4 | SOL | 59.39 | below | 59.21 | 59.21, 59.21, 59.22 | YES | [tx](https://explorer.solana.com/tx/Qaj5ySqhqpW6cSkhw1YnJVod2DT5hAVwCG4hUuURmYmbhT5wkyk4qU6XNkv9zr1PM32nvLTSUKjm6xteiqfkgS7?cluster=devnet) |
| S5 | BTC | 48456.12 | above | 46738.00 | 46714.00, 46750.00, 46750.00 | NO | [tx](https://explorer.solana.com/tx/9QSjUHxM6ufoqkHNF7fSv2iAhDw7cuibyRywJFeg3UCeWMhXcjNyfNCPCLUuv4jQPbJ1wjNxw6zYSSvkDPAJT58?cluster=devnet) |
| S6 | ETH | 1430.97 | below | 1421.25 | 1421.31, 1421.31, 1421.13 | YES | [tx](https://explorer.solana.com/tx/4ZzSpSFdVkb1uFtDvi365CtUDXFhV59d5qir2SLkRh3jJ52ZQjhU5SAPXVU49S8F4T3gz3p4GXC9r7bgY56xwm2b?cluster=devnet) |

## Wallets

**Ours (PerpGuard test wallets, devnet):**

| Role | Address |
|---|---|
| trader1 | [`4yY8LQPLbdSEpdwDQY5ktMBaPU7YVo9A6VbGfcShpVr6`](https://explorer.solana.com/address/4yY8LQPLbdSEpdwDQY5ktMBaPU7YVo9A6VbGfcShpVr6?cluster=devnet) |
| trader2 | [`HPkVcGbvusiwW9YnMBSvyuxtgPuUNdSgJDyTLzn2YH9p`](https://explorer.solana.com/address/HPkVcGbvusiwW9YnMBSvyuxtgPuUNdSgJDyTLzn2YH9p?cluster=devnet) |
| trader3 | [`BdcVmuVtsSAbYHEczYbLo9ERLtmRFZfkgSD3J7daL6xS`](https://explorer.solana.com/address/BdcVmuVtsSAbYHEczYbLo9ERLtmRFZfkgSD3J7daL6xS?cluster=devnet) |
| trader4 | [`CXLJPFjGcMexzowbeaVsPBdLJCFSryxHbcf9UusCRuw8`](https://explorer.solana.com/address/CXLJPFjGcMexzowbeaVsPBdLJCFSryxHbcf9UusCRuw8?cluster=devnet) |
| trader5 | [`GdLSnHm3RoSrAyqpiMjXX6VQeHek9D9De9Gy6UQpu12P`](https://explorer.solana.com/address/GdLSnHm3RoSrAyqpiMjXX6VQeHek9D9De9Gy6UQpu12P?cluster=devnet) |
| trader6 | [`7c3pswdv8WUk8966qxj2dASDDoxb9CNxfyppRYsoccxX`](https://explorer.solana.com/address/7c3pswdv8WUk8966qxj2dASDDoxb9CNxfyppRYsoccxX?cluster=devnet) |
| trader7 | [`GXJWobmN6k5GxfEH2qy5d5votaBJUBToiZmgNHXiwx6P`](https://explorer.solana.com/address/GXJWobmN6k5GxfEH2qy5d5votaBJUBToiZmgNHXiwx6P?cluster=devnet) |
| trader8 | [`GcnDH8DE6BbFXu2Q5aXmiPbvAsst77kBPYZumQbUbUgn`](https://explorer.solana.com/address/GcnDH8DE6BbFXu2Q5aXmiPbvAsst77kBPYZumQbUbUgn?cluster=devnet) |
| creator | [`A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED`](https://explorer.solana.com/address/A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED?cluster=devnet) |

**External (any signer not in the set above, touching our markets):** 0 wallet(s), 0 tx(s), 0 test-USDC volume — none yet at generation time; community/demo traffic after publication lands here.

## Canonical-collateral lifecycle

The canonical mUSDC faucet (`POST https://pm-amm-devnet.vercel.app/api/faucet`) returned `429 daily cap` on every attempt Dec 8 (retried every 15 min by `funder.py`, every 5 min by `canonical-watcher.py`). The watcher auto-runs `canonical-lifecycle.cjs` (create → LP → 2 swaps → resolve → claim with canonical collateral `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`) the moment the faucet reopens; those transactions are flagged `canonical:true` in `state.json` and appear in the table below. Not yet run at generation time — see watcher log `canonical-watcher.log`.

## Refresh these numbers (coordinator, ~21:30 EET)

```bash
cd ~/workspace/hackathons/solana-perpguard/pmamm
node metrics.cjs     # re-verifies every swap on-chain, recomputes volume/fees, rescans markets for external wallets -> metrics.json
node gen-docs.cjs    # regenerates TRACTION.md + DEMO-HANDOFF.md from state.json + metrics.json
```

`metrics.cjs` counts external activity as any successful transaction touching our market accounts whose signer is not in `state.json:wallets`, and sums its collateral outflow as external volume.

## Every transaction

| # | Type | Market | Wallet | Detail | Explorer |
|---|---|---|---|---|---|
| 1 | mint-testusdc |  | `4yY8LQPL…` | $5000 | [tx](https://explorer.solana.com/tx/envSnacpZ4ipexwSYvNu8qQoMjh1sD2YtzxJc9aJUVtySBKMHdkhuRBzqcNfB52P8xBZ2Qco24YbYrCmyfaTXgS?cluster=devnet) |
| 2 | fund-sol |  | `HPkVcGbv…` | 0.05 SOL | [tx](https://explorer.solana.com/tx/46pZ6JeQBKFCC7G3G5ePG2utu4cWsnxiHBJytc5PcaSGwVJBXws51UmcfLrtU1x4ebNbQh6vA4mD1of8mHVqasnY?cluster=devnet) |
| 3 | mint-testusdc |  | `HPkVcGbv…` | $5000 | [tx](https://explorer.solana.com/tx/3j3eNee3TYaFoKrtNT9m7aGjGDBrmZA8W2oTVBDktUUHkPjLdyRgM7ChAb2SkyHSY7ywQ7Cbm2S5ov7VD2dmRkb1?cluster=devnet) |
| 4 | fund-sol |  | `BdcVmuVt…` | 0.05 SOL | [tx](https://explorer.solana.com/tx/49fbkudrSd2YSnd9a9hYFoCZ78cyATz4Ygqh6AM8TNyamwR6PpqbDh6iVwwK55n8BQ4h8JJA4pF7s5YMBc1PZGWz?cluster=devnet) |
| 5 | mint-testusdc |  | `BdcVmuVt…` | $5000 | [tx](https://explorer.solana.com/tx/4f2xLYGrY3DQB4qp27FnUQSEUR239P3crkkgbKgr2mAtFW4UaUeU22a5p6YzCD5A5dLenwzJpeFGZwJmW2PqBXP?cluster=devnet) |
| 6 | fund-sol |  | `CXLJPFjG…` | 0.05 SOL | [tx](https://explorer.solana.com/tx/26pk6JLaQuZ2AD6kKaetYMJKYyyYfk7gA3eAzmVdrUGxCTfT4Km85s9yv5xfM5jKRwJxLRuVkktx16sMkAJo5mJZ?cluster=devnet) |
| 7 | mint-testusdc |  | `CXLJPFjG…` | $5000 | [tx](https://explorer.solana.com/tx/4YU358v6LyLnXnn1vSRpRhZZ4eXYQEyouCv7kBzG4SRFRYRLXDd4bBLixdLYSjMeA7eJ28wXaEhwbSujegLCmoNY?cluster=devnet) |
| 8 | fund-sol |  | `GdLSnHm3…` | 0.05 SOL | [tx](https://explorer.solana.com/tx/51HRehSQiEKg67eZ9KvHx46i7qh6w22wdpVWD4chQTMXsRw9T6tgiepuTo4Ed7MQ12SLLwQLzQRNDhQt4uTqkqkB?cluster=devnet) |
| 9 | mint-testusdc |  | `GdLSnHm3…` | $5000 | [tx](https://explorer.solana.com/tx/4iaFSR2jCUq9eQVbD8LZsuxMS8xmBB5C5ti5WZivdYmV2BZxDo3DiYBYSiJRGXCRPE8xLWkvcdGSvYu5X7ZZyqgk?cluster=devnet) |
| 10 | fund-sol |  | `7c3pswdv…` | 0.05 SOL | [tx](https://explorer.solana.com/tx/3s9xvJ6m2BUdNZmYefapeGGHiPkhtRFR3Xxzw4NxbUWhJmwtq9cpyp7Muxf3v65RtG39MYWntwVpcfb34xyyeMWP?cluster=devnet) |
| 11 | mint-testusdc |  | `7c3pswdv…` | $5000 | [tx](https://explorer.solana.com/tx/3Bq82AgFoBu1ArVKFExc91BCbwiuZ6oRsqC41E6SLJhpx9eFwZ6BUyW2khxiEyURQ6Hs27frq1duRyuzd4nk3mkv?cluster=devnet) |
| 12 | fund-sol |  | `GXJWobmN…` | 0.05 SOL | [tx](https://explorer.solana.com/tx/5TagUXNFRzSHkQ52pu6LsumB1QXiTw8bM3CviQSovnMFDxFVSBkKkaCrbWNQYNGwxdWepv9bUqoVHB9TgLV2uH9C?cluster=devnet) |
| 13 | mint-testusdc |  | `GXJWobmN…` | $5000 | [tx](https://explorer.solana.com/tx/6122GbdAQGRkeCZ9zxbjVcCoNjYY97h5RzmQvru6sTcPaGfgdvbvcpmggfCiHUvarSPw6pnRiveFuTV6cZRk8z8g?cluster=devnet) |
| 14 | fund-sol |  | `GcnDH8DE…` | 0.05 SOL | [tx](https://explorer.solana.com/tx/3VjJVmk1n3eZBS1j5SU4LG7Wxc5gjFYUhoK8vxBPxi6xjewuckzzDUxdAPVjdJf4iTPumcZicH6GnTjVZNLfaKDX?cluster=devnet) |
| 15 | mint-testusdc |  | `GcnDH8DE…` | $5000 | [tx](https://explorer.solana.com/tx/ydHXRRVLjpA45ViYMHcPQc19h3uR54gztLu2NVmJHFLotdxxpjW5fSc6yQveyypGoWmg1ydxfYZhdesiwv5p2d6?cluster=devnet) |
| 16 | create-market | S1 |  |  | [tx](https://explorer.solana.com/tx/4mPGruHqW8z8nku6kxGrKhJ3GfKbfcmuW3ixjGFLTiYA4LT13wAmYVthdy6RkGkUr3R39ZthgpRNWLgrGAUzaztZ?cluster=devnet) |
| 17 | lp-deposit | S1 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/8abjQikeqqAwo3Pu4Fz8RALAjpMLZZwZBCbqyJf2aEHoitiyoSLAh9tivGQsQqZUAkrvtiDWySRY6NfdC5WWhyd?cluster=devnet) |
| 18 | create-market | S2 |  |  | [tx](https://explorer.solana.com/tx/5HjurYzHfDTjycK7CjMarzAE4t6oU3L61x5caHQYYPqfscN7kSmR9kAyTEaAKw3T1LFnPUqcCresSBeTyKM4pjMQ?cluster=devnet) |
| 19 | lp-deposit | S2 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/4tzXvKTzQDJZeya8fxtiLN6BoBX6xAEgFudnQ8t5fxLDvSNehnmmMjGBZZNdgQegYyx1hknHcdSVA6tkSVkTmKfB?cluster=devnet) |
| 20 | create-market | S3 |  |  | [tx](https://explorer.solana.com/tx/ez3LQ6ocTELEyc3fT6939BpnjKGU3nnz5QyaxDR9LBd4iE5kppDfqgxvQtzUH152bWn1FA3VT6GbRurKrYH3MdR?cluster=devnet) |
| 21 | lp-deposit | S3 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/2Z83BqaoErRufioDbFoVru17J62cpbUaBBcA3otSCm8rUEHkcVFS3b3K1LNDcpNbDQjRqzh6p1jXugSbiPmizu4C?cluster=devnet) |
| 22 | create-market | S4 |  |  | [tx](https://explorer.solana.com/tx/rWhxRadzxSdZAgnFSPcMftLTKBrVDz8V8ov6FMrAngdNzhimC33Jew3iR2iBgn5pzK95NkH1twV7LEf6bmW4hoq?cluster=devnet) |
| 23 | lp-deposit | S4 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/4r9m8XbUisAFYCakwnGtmkGiSkyzDFxQe8Wr5LqLbZiofG68aUjcEYk3SCThsiAYzAzNSMZeScRHfaynmAzhJoC3?cluster=devnet) |
| 24 | create-market | S5 |  |  | [tx](https://explorer.solana.com/tx/3BxX6fNm2fCN2YnYTNj8GSzp3y3ggwnRz7UaJZ2yNjmJnbetcyxwJnJ2tRhq9kVMxjAxBoWD9F1PFg7haDzKRUdQ?cluster=devnet) |
| 25 | lp-deposit | S5 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/253iLwG86TiX9dFiYnBpgd8yGpKLXyoJUQiXYSUXAEm61mE35D99NRzPD15vPEkTJC8tCZjLAt7BDgYZzSDLjCRF?cluster=devnet) |
| 26 | create-market | S6 |  |  | [tx](https://explorer.solana.com/tx/aLH2EttVgeonpea1Zge4sZEHEVdwkfHnfMB3zWMG9NLaHedZKpUJAVfuhSpsr2io5x2tPTL4D99k6UMQznRKCnP?cluster=devnet) |
| 27 | lp-deposit | S6 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/4pdzBr9RPUb8wMgBRnEQroZwDySJ1ZYTz3jadAxdsErkJFnejoumbiUoEPu3nPpVULMbCTzodHNJygsPRiWvF6sW?cluster=devnet) |
| 28 | swap | S1 | `4yY8LQPL…` | yes $25 | [tx](https://explorer.solana.com/tx/25isQmjbLYCz5axtP6YkzvzuoJjznkJLEVzWfVERz5GBUU1wXge4inytwNyYQKzvmMCbY8jYveNQdQmPivmiHfsK?cluster=devnet) |
| 29 | swap | S1 | `HPkVcGbv…` | no $18 | [tx](https://explorer.solana.com/tx/M8P3bv6CNyGrNmsFL4xJxVBp6Kxvgs5TZGDUCzyd2RQPawEpXAfd2yiBqrUGyhbrzHDdGEPDP322uczNMipyzKS?cluster=devnet) |
| 30 | swap | S1 | `BdcVmuVt…` | yes $12 | [tx](https://explorer.solana.com/tx/mRar575siax1YarimatziNCrNmFrQWZbeKAtBZD4ZyY9ZfDJjvWuhnNqDWjD7Hy5DdeUogeyubkGYfP7CiKfCzc?cluster=devnet) |
| 31 | swap | S1 | `CXLJPFjG…` | yes $30 | [tx](https://explorer.solana.com/tx/2xmZbsHiUJC2JrMoNno7s28g5LKBs9RPfoBpTSo75WFaBXgFc4341NHMPqto1khQowjAUsgJ5gmodQx2Mywu9PfM?cluster=devnet) |
| 32 | swap | S1 | `GdLSnHm3…` | no $9 | [tx](https://explorer.solana.com/tx/5x65XuDDZPsEMXjVP7z4HqhyKuMEo8Dw3eMYRoF2XHkthJChpqgyj7gsNVGpHdxkFEo6q5xgXtAVyGgTHAt4CtXF?cluster=devnet) |
| 33 | swap | S1 | `7c3pswdv…` | yes $15 | [tx](https://explorer.solana.com/tx/5Y15QeqRLhMSF1EsdJDHhVMWJnqYaAMPNmnkfjBnACJyP8Go8gTbFx8jPedyMA8H6gCBS5LTdQBWSb9DNQqsyMi?cluster=devnet) |
| 34 | swap | S2 | `HPkVcGbv…` | yes $20 | [tx](https://explorer.solana.com/tx/3vgAfobjzng69Mhd1Ebdbi3YD2wNvBp3LdWLBQEL4Cxn6q4q9qJYy5D33JPxTYhjzXAiEbfFvqGRqGBosKVFRGdf?cluster=devnet) |
| 35 | swap | S2 | `BdcVmuVt…` | no $14 | [tx](https://explorer.solana.com/tx/2xJMUbZNUtdWH4NxYEdPUnCjUZXkoH5ZFhron8G4PpEcthDLHN9NjRpP3YyPxQUmDkE6Nf9xqCShdKwh3e3pgAnF?cluster=devnet) |
| 36 | swap | S2 | `CXLJPFjG…` | yes $8 | [tx](https://explorer.solana.com/tx/45eCGarK9muWWk7B47gUPneb9XzJfXHMquRzkWFDXwwZRE1Awmb1XdsXFidydkdXcZVbbJfDPshFcWg4rXJJgUZv?cluster=devnet) |
| 37 | swap | S2 | `GdLSnHm3…` | yes $22 | [tx](https://explorer.solana.com/tx/EqBYh5n173Apog9HabCMCXnC15hVXEvTj1v1bRKXw6bZ2EusXqY21VFScuARMQzDacEkhzXpHqoNDnZyANTgd4z?cluster=devnet) |
| 38 | swap | S2 | `7c3pswdv…` | no $11 | [tx](https://explorer.solana.com/tx/3mptMdnFiiLbnXFJWNDbGyuH2tZqb5tV2b2FTRAqfLZLpvdQcHmWF8x97zLhMhgdhCJ2QT8pwMoEhvdhcspdj3aU?cluster=devnet) |
| 39 | swap | S2 | `GXJWobmN…` | yes $16 | [tx](https://explorer.solana.com/tx/5nKaxtwMerDsnw3CGTGu1fmczsyFxZ2euxGJZUk6LPYJ6rLrz9LUDgU85m3o5fUz3rgkUmfe9dTRxSX2ejW98RqG?cluster=devnet) |
| 40 | swap | S3 | `BdcVmuVt…` | yes $15 | [tx](https://explorer.solana.com/tx/c8fL4RTUT5oV6Lisp6jyJYSiAnY5rGH94boxD74xUcW7YpnFiFbXawqFpArcyPr7DESwnggmdMdYTKxPm7JPJLL?cluster=devnet) |
| 41 | swap | S3 | `CXLJPFjG…` | no $20 | [tx](https://explorer.solana.com/tx/2rex1Aobprzs9LFcvJZRDxjyJ4c9vSkqHttcnuFrCwPzbTxdkjqkX8HpXhHtDpnBfzi9cuexTxUCNmRCViQ4qt3X?cluster=devnet) |
| 42 | swap | S3 | `GdLSnHm3…` | yes $10 | [tx](https://explorer.solana.com/tx/2nkuzzNSUBRaFuXUkuVfywEJge8LqQBtWiimCiQNfCc68ZLcGYLDk2dx9ZAdT5qYpVxN7u3j1tjsaJdUMMBK2ZNx?cluster=devnet) |
| 43 | swap | S3 | `7c3pswdv…` | yes $26 | [tx](https://explorer.solana.com/tx/2fAViqrheajiqjnbUfKS8v6nxtUirpog4CiAJmT2NGLvbM6PzexGRu6dJSVwL5km8RByyeH86o2qXfJv2zZAvAEw?cluster=devnet) |
| 44 | swap | S3 | `GXJWobmN…` | no $7 | [tx](https://explorer.solana.com/tx/555gPpDjxuwuWxJ3J5erhR2puWSp7kxFigXBFm2RBa7fNTSTMXe2RXwM5GuBwvC7oxNat1bJdzMgfgtmSGLv55sJ?cluster=devnet) |
| 45 | swap | S3 | `GcnDH8DE…` | yes $13 | [tx](https://explorer.solana.com/tx/5R5mL7X7F58uLXUgkTWXZMemYvwrVwVkeN33rkBDVg6KkCRY84b6dxUsq8M1S3zQDB6Bx7CvfAZU6ZVkheLZA2iB?cluster=devnet) |
| 46 | swap | S4 | `CXLJPFjG…` | yes $18 | [tx](https://explorer.solana.com/tx/2tuR7UNCrdsJtfkfXEP9QWV4eEQVLQqfYyvu9QzoDjGLhBHUwYfWKEPC21UU6vpd14TxCZWc1gNWXesaEkFZPMbH?cluster=devnet) |
| 47 | swap | S4 | `GdLSnHm3…` | no $12 | [tx](https://explorer.solana.com/tx/jRwEMnC8ufWCoseyQHtmCqjZvqT2XjDgBtYjsySpaxaPPYoMC6aaSTJKanPCh7RVvnWEMsgQH77i5h8o8RqxK62?cluster=devnet) |
| 48 | swap | S4 | `7c3pswdv…` | yes $9 | [tx](https://explorer.solana.com/tx/5MMSFHzN8rBLDbYk1SKiqsHrkPxfJsB1LCEzo9aZaZHTZjzmbTBoUGAufpNUYajzqkfTQhqt8CtiPVkmPVa6bf7L?cluster=devnet) |
| 49 | swap | S4 | `GXJWobmN…` | yes $21 | [tx](https://explorer.solana.com/tx/4DHrAUdjsC3m2Fy3q9fNUAi2N2ZdXPNkoaHrnujZXAWwKGBoKqgsJBjF6uNLgmt9QL3FEU4mgv5NcCSH5ZVL65gh?cluster=devnet) |
| 50 | swap | S4 | `GcnDH8DE…` | no $15 | [tx](https://explorer.solana.com/tx/2kwqBV2ZjRiWVd7twkxJgUzEpC6kUicSM4Mw5X1G9hwJN75ric5rmhT9W2D8AsnCXzQMnZNJtVybNPyFyAsA1bvf?cluster=devnet) |
| 51 | swap | S4 | `4yY8LQPL…` | yes $11 | [tx](https://explorer.solana.com/tx/3EBmM7MxJbC11pWA65VdmiEGwKehZYdsLpWy4iZKzu8oMqB9tMzxvyGV69BzmGyZHDVky5GmQrBAcyWN9fWgvHo7?cluster=devnet) |
| 52 | swap | S5 | `GdLSnHm3…` | yes $24 | [tx](https://explorer.solana.com/tx/5kQBaiQactZfTtPpjG4AHtu3wij5RArtG7nFDJtVff1xzTj8saYMCvTZ7ivtaUPemUoZy9PHyuKxzkLGZYqX9y6b?cluster=devnet) |
| 53 | swap | S5 | `7c3pswdv…` | no $16 | [tx](https://explorer.solana.com/tx/3fAQN3gk765woC3NZBCU3DG5xFiiSi67f8f6nVWtqeVVVB4RSU4rXZv1H7YWj8bqfuk4GFBmpj7jxdSjAhMRUyVL?cluster=devnet) |
| 54 | swap | S5 | `GXJWobmN…` | yes $10 | [tx](https://explorer.solana.com/tx/5CPjkyJYZjXaStDY5kF16eQWrTGVe81nHaV5Khgk7mnimmSuzxhWXzyHRgRvLMdKpm2JLm7y7puqMrxLHkWe6UdV?cluster=devnet) |
| 55 | swap | S5 | `GcnDH8DE…` | yes $19 | [tx](https://explorer.solana.com/tx/xMb5Epp2L3XkEuK94yzdQ6hsjgfAV354TopXAcJW1hiSWmLqTaHDUFJcH9X7fUtQwtTC21VBzmJczBisnSeJojx?cluster=devnet) |
| 56 | swap | S5 | `4yY8LQPL…` | no $8 | [tx](https://explorer.solana.com/tx/5QwzodSnyPRxaA7G95YBhFKr3duSQvKN1g36f6H57peTZR44w4sA3vpaWgFSHad7kpHy7F3Q43VwuiEjEEtHW7Jv?cluster=devnet) |
| 57 | swap | S5 | `HPkVcGbv…` | yes $14 | [tx](https://explorer.solana.com/tx/32KfF5X3YUZChhEmoBT7tGDe3oGiTJoGzv2QoFwUdjVdUyUFKZEQ5vmqWzjdZC6nnUpNKR8Q8QRTRSqPKsd7i2K2?cluster=devnet) |
| 58 | swap | S6 | `7c3pswdv…` | yes $17 | [tx](https://explorer.solana.com/tx/4XYvyqvHKbRLJnxoi24KvJ5nXuYwPjoD7zK48FzfdhxQwYEhEkSiDRJp9GmspiNfbWFqVafidDMmbZffQB8Ky9Cb?cluster=devnet) |
| 59 | swap | S6 | `GXJWobmN…` | no $13 | [tx](https://explorer.solana.com/tx/62wnUK93WzcPH2Gj4YY8FgzjNCUjJCM6cTcCpqRE5jg8NsMHyTfLjJa8DJH6eLDYGKGhudSbTDUZumrAKqrYJFDW?cluster=devnet) |
| 60 | swap | S6 | `GcnDH8DE…` | yes $12 | [tx](https://explorer.solana.com/tx/3WCN19dLycGvoCMxuqg2QUTvJpoaQPDrCjUYfPRTqnGiLYr6Jmn5rRjs9yUnJottVJMnoAya7Ektwjp8snjUaQo8?cluster=devnet) |
| 61 | swap | S6 | `4yY8LQPL…` | yes $23 | [tx](https://explorer.solana.com/tx/4L2YrA7xcX3nwVn6Q3HUzSoCDCdubrbb8t1yeYs1nt7KBu1TGqb1WrWrqpm8VGVnsV3ga8F1kn81PaXcpLDCWaBc?cluster=devnet) |
| 62 | swap | S6 | `HPkVcGbv…` | no $10 | [tx](https://explorer.solana.com/tx/quAzecGXzMcaPFpixXZmuyNhnBXNMHVLR6Txzq3SSdqWgKdf8nrLc6VKDaD14zj9XNE856waP4f2iziNzH4RXcw?cluster=devnet) |
| 63 | swap | S6 | `BdcVmuVt…` | yes $15 | [tx](https://explorer.solana.com/tx/2C7S2maDibc1XF7Jek61NFXnqUYr6xbCNeXwVXiBy1ztNfUhX5VW6QWrPf9ZbyfKpcpPy7Kn3rbvBzfAHQDTHiuX?cluster=devnet) |
| 64 | swap-sell | S1 | `4yY8LQPL…` | sell yes 10 | [tx](https://explorer.solana.com/tx/5dbQtNjmLVJMYMTkhg3Bv763Eie9Y4droqXXfDWJKnQRudnEBrBwQB9x1PEQrqRveLEDXvpNCdENf3bLxSGp3yWt?cluster=devnet) |
| 65 | swap-sell | S2 | `HPkVcGbv…` | sell yes 8 | [tx](https://explorer.solana.com/tx/583hDrJjkoE3Gs5xCGYSBM1D4CVsvbKxVGyxwth9TQqLTQm4m2KFvAhB19z4QPnLwGjApBLNCBtHSMZQUTNbhewU?cluster=devnet) |
| 66 | create-market | L1 |  |  | [tx](https://explorer.solana.com/tx/4KWAwL5XF5UPgC5USFbEvc56299jH7WUAdrSXu9VJAM7DSFQhwv9DqRsdePZCesHK1s9WqUomA7dPc2CoFY8jiBT?cluster=devnet) |
| 67 | lp-deposit | L1 | `A4mhVUUZ…` | $200 | [tx](https://explorer.solana.com/tx/3jyZYKdgjo831tWo2F2EpqT1ruNRtFxnGSmQWyW4WdFWaENbL2YXRJhrXmne7Lw3nmTeNeUUtBE8t2wRqW4GEjA5?cluster=devnet) |
| 68 | create-market | L2 |  |  | [tx](https://explorer.solana.com/tx/2NRpgtBUshvbqxVgnLXiUWteEpJH6RsWihNkNZoA1KNdF7XV4XBjy1chqanUqzCry1XX41nXQeWP6yEVpfUi67Xq?cluster=devnet) |
| 69 | lp-deposit | L2 | `A4mhVUUZ…` | $200 | [tx](https://explorer.solana.com/tx/4PQB9mKc2Gc3TbpcCmZXB5t1CCY1oSCuFiRNF4Db4zD931HSFm8qn1pdfrXfv2QTigs7i21SvDX2eRPsJVvF6oUc?cluster=devnet) |
| 70 | create-market | L3 |  |  | [tx](https://explorer.solana.com/tx/pSyVdBm7ZzScSbzBGGrGnx6WeBvuDVFuTk9FsVBzQftJz6Z2aogKZzN4hpLr2BsJozPFpZ6Ro6zCZxcQxLm9F52?cluster=devnet) |
| 71 | lp-deposit | L3 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/61FV2TEUPdh8VnAh5kzGej9oCZ9p8QY9Dm8QNgogHR4WBjyjGk8neERKH14hFQvPsnvF7LBUTxvSmfyHPuyXyP6g?cluster=devnet) |
| 72 | create-market | L4 |  |  | [tx](https://explorer.solana.com/tx/3f9Wiqs8dWAVWCNNCShzWYi7FWkZdxs959kLNPS12CcGXDXfGo5Cccw2raGJozWrY1QKwVxq39MVrVF9k2JPRYvj?cluster=devnet) |
| 73 | lp-deposit | L4 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/TqNZST76tczDQdgchcYyWBikMG8YHA3N8nkcvNwfBh36RqVNjmQz2zbyN9ZjRMKCNSXV3wmMfJhfeAwWZJc7B2m?cluster=devnet) |
| 74 | create-market | L5 |  |  | [tx](https://explorer.solana.com/tx/4BMWaFynPu1WMPJhPMWNEEg5C3JEbRUXc4Bi8cGim5tZ4iJCRDPgPUTBycF92cgxoBW25h9AQrPRHzwfXq9H7YSJ?cluster=devnet) |
| 75 | lp-deposit | L5 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/NBDk9SopvdNxUdnqbVYdu51eXw1Muvpa41NmJ3Bjrwqq9ej5xzg3akq6Zq1WCj3rjw7EJFrTN6yAdx8b9aMK2hk?cluster=devnet) |
| 76 | create-market | L6 |  |  | [tx](https://explorer.solana.com/tx/Evd7MiRZv59cpt6tA1JcAmkAyG9975RStBs2QQfTehMKi5ocA4r5TQ2irh3mSLXEoKd689AtS9cbkrwwXZLYrRp?cluster=devnet) |
| 77 | lp-deposit | L6 | `A4mhVUUZ…` | $150 | [tx](https://explorer.solana.com/tx/2yhJaRmnZgJ5sa2C5FNnERzSEoAWXUbZf9sK8k7a2z3FR4UpJQRHSsgwxRtRRYidZDJv1UseUU5CZg8xT1cgV4kj?cluster=devnet) |
| 78 | swap | L1 | `4yY8LQPL…` | yes $30 | [tx](https://explorer.solana.com/tx/3wjwDjJ63UtH45vQtBnKZ3cAfGYpSTygR1DehTJ5ox6sJnY6BYayNExZssymrrXfrsFNveDYYCMA1y4Terx9EEeg?cluster=devnet) |
| 79 | swap | L1 | `HPkVcGbv…` | yes $15 | [tx](https://explorer.solana.com/tx/4A1RcjrPmmjbm37x8KMscaQERySvhTCf4C5FW8EZjuujKqchWrwK26C21vNm6McgYJKFMvCwmTEMeTiKiVgrADv1?cluster=devnet) |
| 80 | swap | L1 | `BdcVmuVt…` | no $20 | [tx](https://explorer.solana.com/tx/3Hpn2qHG9LRQZyU3rWRc7LgeCHjh8NWTo8hNjwgPutBv4uAg11CfXzZa2FxFWcuCFqoRGrYUuNMhBX9s3vjfQdRF?cluster=devnet) |
| 81 | swap | L2 | `CXLJPFjG…` | yes $25 | [tx](https://explorer.solana.com/tx/bHQnsUgnDRx8iy9RPjQ1AHtVKvhpLHHL3CSbKU6s7MtKXRhMB3FChqkKKqBbvHiHGmB6UPHiyLfp6N75P2mZ7BE?cluster=devnet) |
| 82 | swap | L2 | `GdLSnHm3…` | no $12 | [tx](https://explorer.solana.com/tx/3vi6BxTUAdUoDCPbrb5HxDuaJSSePkSXuCYRMCTsbSLyURwwf3xa7mw11GeeVVHmLjqKCDeKwaG1AqLxiY8kJiZ6?cluster=devnet) |
| 83 | swap | L2 | `7c3pswdv…` | yes $18 | [tx](https://explorer.solana.com/tx/F8hmzmE5w9jfquwDmvVSsmozfXpFtMU8EcN5mk1Q8YmxwRuVup4CJKogoPRKCWd4VoRUNhXcwnh3epj6ASXkJp5?cluster=devnet) |
| 84 | swap | L3 | `GXJWobmN…` | yes $14 | [tx](https://explorer.solana.com/tx/2MMJHxuCUddhoN5Zw361e9hG14bj6Qtd41KaYo38WAhmJU1h4qqzEuopdKjKMVcSn3CdSA5Die36crUKeUqJK5iM?cluster=devnet) |
| 85 | swap | L3 | `GcnDH8DE…` | no $22 | [tx](https://explorer.solana.com/tx/tL4unXC6HkxuFznyrbBb8gdHkDUoYmzVBf4rhPfmN5YV4s7rKFPTPh4zeG3muYM72fKz5cw4ieWturENsYdL26k?cluster=devnet) |
| 86 | swap | L3 | `4yY8LQPL…` | yes $9 | [tx](https://explorer.solana.com/tx/2mbBukMCRJom9g93zJCMJzA2re2mzzfPJDENuBAA8JRRCUL6tKHEAAnsfHP928McSEt4Wwx9EvNmiJjmiWorwT2k?cluster=devnet) |
| 87 | swap | L4 | `HPkVcGbv…` | no $16 | [tx](https://explorer.solana.com/tx/3UEWAq9yxRNmCVDuTK9r41ZExAkfZ2471Z17mLP1WE5niZUVNkG4UXN9pSYYEG2hpKKSzvMnHBqegm2V8GJaAm3C?cluster=devnet) |
| 88 | swap | L4 | `BdcVmuVt…` | yes $11 | [tx](https://explorer.solana.com/tx/3WEsiXkHoK8Sr7M7MjZ5uH3gv2sRKishX4iJKNNHsqi9FRbdpBzy3NuQPngDBMBsea4ctFowyEgRR3t1FasRpQim?cluster=devnet) |
| 89 | swap | L4 | `CXLJPFjG…` | no $19 | [tx](https://explorer.solana.com/tx/5kkar4i5BypfpzMiowc72jLZ1aRHpy2k8BbVRrKmZs9pjoZnefEJubXyKuyScmsZcTtC2R4s9mKR231LiEqZ7ugq?cluster=devnet) |
| 90 | swap | L5 | `GdLSnHm3…` | yes $21 | [tx](https://explorer.solana.com/tx/QvHcuJrjyLZ2QRzNNeexuWbTDAMQ1xf3Gze1amHE8obtXrLxPBFpdgXEiK6paFLoNa17oAXYeT3PySdciA6b482?cluster=devnet) |
| 91 | swap | L5 | `7c3pswdv…` | yes $13 | [tx](https://explorer.solana.com/tx/3iH3jb1sQEkaSK48ng3Gor2B8hnYkyhei5tDZLpVn45yQZxiSEt77hDniSFbJmpDpGzvqPAm2WeeAqEHs9ZHvkay?cluster=devnet) |
| 92 | swap | L5 | `GXJWobmN…` | no $17 | [tx](https://explorer.solana.com/tx/PMoLxT3mkFBtRBzfLppoa1wktNSnQzxh6hyXdVCrqJjsNzLris3riPBCSFNRqENxLvLTGLEterbvYv3Kc1kgJzo?cluster=devnet) |
| 93 | swap | L6 | `GcnDH8DE…` | yes $15 | [tx](https://explorer.solana.com/tx/vdmxGbqcjRxeyJwfyc9oVsHTdosx62AF9EsMk57mVxFGJXv75d6A6e6JERe2xqXqRb5ExezCtxrAZvDjRmmkyUG?cluster=devnet) |
| 94 | swap | L6 | `4yY8LQPL…` | no $12 | [tx](https://explorer.solana.com/tx/2Pmj6r9s5Gk1KUpfoDGv7enXLUBjjGnshqeDrva8RQ5PnRnW6gEQPgY79s58SaGWuHjdJYQms5Qe6hJVXiqmYFvt?cluster=devnet) |
| 95 | swap | L6 | `HPkVcGbv…` | yes $20 | [tx](https://explorer.solana.com/tx/33Sj9BA3F2rfWG25DVxaVb2V7JuLL1Cpdyqc24gpXAy7w5JJZ1v3BUz2F8HdbKjdSUXfzykT8ECnVaSpA65SqyuP?cluster=devnet) |
| 96 | lp-deposit | L1 | `BdcVmuVt…` | $50 | [tx](https://explorer.solana.com/tx/2z1WMFuufUHetQK5YA1es7TEkThMcmVYr2mhRSLSV2XW6s3jdbeLYxiZm7mY9pqDNBkUgQuSbkKQBN3sZp87tzRV?cluster=devnet) |
| 97 | create-group |  |  |  | [tx](https://explorer.solana.com/tx/61Ej5bWdEkZevZnVsrTTKJYuu7HGETnHNNEZwFBpTDCSsGAJxLNvVinuRDMNCGx3tUFPQjmuqTFutSvMfo1pnYn6?cluster=devnet) |
| 98 | create-market | G1 |  |  | [tx](https://explorer.solana.com/tx/43zdvGfpFsRPxQBYoiw9yR4tk3CNCcZ8rxM8WLHefewMdT28MPh1j3Wzd1fJHADojApK7zQnFzop2dRKh7grwos?cluster=devnet) |
| 99 | lp-deposit | G1 | `A4mhVUUZ…` | $60 | [tx](https://explorer.solana.com/tx/4coyKksGN2bYJRheBW5Z7TeymvreoB34eCiTipXtgA21TVgCoH7awCrmNUsYeadh6j9tGVMuZYsXqqWbryyDPNe3?cluster=devnet) |
| 100 | create-market | G1 |  |  | [tx](https://explorer.solana.com/tx/2EFgmUzfAzbC72J3YYZGS9iHnyBh7rnLLKcbdC5TYUnRN5hRYusZNa3T6oyJB6fn3wDSYtCbBM4BcD57nWQTdoF3?cluster=devnet) |
| 101 | lp-deposit | G1 | `A4mhVUUZ…` | $60 | [tx](https://explorer.solana.com/tx/4pcKeBapzz1sbHkiGVB2mEZCXkjxCndkpusEt8Q7bKnhRTTChSzpDEYYy5mWmsGR6K6E5waNyHMAPp3J5Me7gsBY?cluster=devnet) |
| 102 | attach-leg | G1 |  |  | [tx](https://explorer.solana.com/tx/4q3CTu2mQ8RHVJgdUF9RbLE9uAB94Dcr3wisG954ahdPwv8UtT85KG7AUnwwWMxAzGKdJwR2WvP5A27rVpYhXpcr?cluster=devnet) |
| 103 | create-market | G2 |  |  | [tx](https://explorer.solana.com/tx/3bdhZUU4utJ9VtKEY5VRuNsAcmgt2tNKVcufN9ZoRG9jbyw5TpkZHDa9igPVix3DFbnK3Zz7AhY8PnPnqHumBUwv?cluster=devnet) |
| 104 | lp-deposit | G2 | `A4mhVUUZ…` | $60 | [tx](https://explorer.solana.com/tx/2fqR36VBh7xBFGnQW3kiDQj3QS1fbPKLk4bEzgrqoWyg6SKQ1u4sc3XgwcWiaKLKTn945YLcXwgwoimE87wUyfC4?cluster=devnet) |
| 105 | attach-leg | G2 |  |  | [tx](https://explorer.solana.com/tx/4tGHgRoUypkHG6w5krAr8pvzF64XpHoBi3JfRjeiCsNUs48vbzB61ruW72Qgv4p2wtQAvuoV5JRqV85epPHGeqxN?cluster=devnet) |
| 106 | create-market | G3 |  |  | [tx](https://explorer.solana.com/tx/4VaRsucg38qAxyjap7hmSFxGsXu5TJbAZDfxjmx3qme6bofgQePBtvuznJA9g9kTyRryfM4gB1YZDhZBByhXB78g?cluster=devnet) |
| 107 | lp-deposit | G3 | `A4mhVUUZ…` | $60 | [tx](https://explorer.solana.com/tx/2BMKgW3BErmtFmqzZRizaPgWDQ4gaLNvF4k4HiUR4meVB6KLc1BEMJ3GUg18eF5a6K5oRhNJ5qcvxnWXbWC1yZWQ?cluster=devnet) |
| 108 | attach-leg | G3 |  |  | [tx](https://explorer.solana.com/tx/2Hu6a7Az6UPJkKYj6A24uJ8vtPXKKBPDt9MxcdKYg6hTQR82afJzXaxSgtGXpdUdniNaxTkLMkADFN3ES7yM6Wyx?cluster=devnet) |
| 109 | swap | G1 | `4yY8LQPL…` | yes $5 | [tx](https://explorer.solana.com/tx/2wKWDD5CdELV8TLR48SLzcbqeFJYkdVnopyqdy9dquEDtSQqwML1Q8ZNbVLhVELywjrNowBow1Yz7Rt6sdEYxmYj?cluster=devnet) |
| 110 | swap | G2 | `HPkVcGbv…` | yes $7 | [tx](https://explorer.solana.com/tx/331PLr4bE5qXvpxaUNiwRNCbqWGEmJUrFMs4yCisXA2kxa9RhaPz5bg5gHwyisJJVLMn6RXp411x8ogQjXX6dHaT?cluster=devnet) |
| 111 | swap | G3 | `BdcVmuVt…` | yes $5 | [tx](https://explorer.solana.com/tx/bHToe3is1Pmni6gxZmGzLBdcgh73Zrzx2Ywd1geEscF3mZG3RDUKTeCEVFsdtKhExpqt8iHk1ms4Z3WVse5XenE?cluster=devnet) |
| 112 | swap | G2 | `CXLJPFjG…` | no $4 | [tx](https://explorer.solana.com/tx/59haBw8kH96RQGvnNTL9muNi83AVVswsKb4YuPbLtvSVMAkxWFHht7k6FeLA8ETBjbnxiJvMa4tdApXFQ5N1hEL1?cluster=devnet) |
| 113 | create-vault |  |  |  | [tx](https://explorer.solana.com/tx/54xGLev3sZNZhgioCmqQs9DYfRZJYHagtwnu3jJNkTJHTxyZ2HREC5jTjw9VKyX2HtKdp4U456bGLkU2Ck8BTAwy?cluster=devnet) |
| 114 | vault-commit |  | `4yY8LQPL…` | yes $30 | [tx](https://explorer.solana.com/tx/3Dus1LHZaDHusa72ioXyi1mMvDuRRX94qu6ZLepBGNm9Uk761u5T4FbqQqS2nwnyAYqZZnvApGdwuNvzHsUv71Qv?cluster=devnet) |
| 115 | vault-commit |  | `HPkVcGbv…` | no $25 | [tx](https://explorer.solana.com/tx/EK5DTKZKTWv52JVVjQEMoB1MRAhsQKhhiDWVXikyJdmnx1YpiweU6kC13cfe4x78zUtSfXjpMefXXEeYAykyGk3?cluster=devnet) |
| 116 | vault-commit |  | `BdcVmuVt…` | yes $20 | [tx](https://explorer.solana.com/tx/4RRE4GTUFt8MzSDhT6GouExPX4yovm7KrnBXXqjjNJjM67beAUaXHKR1iHVMXZv7wAjgc3qxXwre5QWn7rCQtzoQ?cluster=devnet) |
| 117 | vault-commit |  | `CXLJPFjG…` | no $15 | [tx](https://explorer.solana.com/tx/5he5Un4tRV3jmTnRCPT9TyGj1DZHGngV1M56g9JPWi9MZKH1RLjmMtmUdiNWUrfAbJCzKh4TF1wgtEYcB1oQueC8?cluster=devnet) |
| 118 | vault-commit |  | `GdLSnHm3…` | yes $12 | [tx](https://explorer.solana.com/tx/hhpHgN8wFEbAeguwsYEKiQpe3GQpLrBtVc5uLLxrsLAxsojQuPhqkc9pqp2d4j4oJesaa8axhcgdwZ2UD6JqyzG?cluster=devnet) |
| 119 | launch-vault-market |  |  |  | [tx](https://explorer.solana.com/tx/4hnfp1uCSrbrjLmjTVCW7XAX8J24yG5fm9ZAv2kxT8nMSeKyFfyoW7JBrm4dPKfGJMkW68PZRdYv8DNEU3h1MRGZ?cluster=devnet) |
| 120 | claim-committer |  | `4yY8LQPL…` |  | [tx](https://explorer.solana.com/tx/24qXw3kqXKppzqutWjVfYL7DGNzuqvEjWmUDV6mSMprcZp3nmPmAEMbFut62VnP7yepS5FLeVT8wyYALMcKgAKja?cluster=devnet) |
| 121 | claim-committer |  | `HPkVcGbv…` |  | [tx](https://explorer.solana.com/tx/db2zwga9UFDPqM65VRJfGMBjmEsa5FuMeZQEGLuFjpeVp7eb9zwLdQDxT68pzkoxpQWGVCCxHBMH1a6U3TUGzb8?cluster=devnet) |
| 122 | claim-committer |  | `BdcVmuVt…` |  | [tx](https://explorer.solana.com/tx/aBvnYm3Ps2UZ7rb1RFBWejEFvBQbg3CvysmsTnmjdT9kJHn7F8Bg9uocLGFqP7dvWtjX8ZEpscoE9faLVPGZAej?cluster=devnet) |
| 123 | swap | V1 | `7c3pswdv…` | yes $15 | [tx](https://explorer.solana.com/tx/gGWVodVAQRCbpriKHWyc6NhaThswhWMNtqBp4Tvrv34dqJjeKnTvzSAW89izrehWrpUAmwL6WHoGUryMHNsXzTk?cluster=devnet) |
| 124 | swap | V1 | `GXJWobmN…` | no $10 | [tx](https://explorer.solana.com/tx/5NdijKxn4ukVHTG1ziBsqoeHBRBHTv8Y6qaQgMXUw48ACaEoXfghTFv4CFkwA5D4ddhL6ibb92oTwke51uw4yMGi?cluster=devnet) |
| 125 | resolve | S1 |  | NO | [tx](https://explorer.solana.com/tx/57iTamdvQ98QvsXmNdGyDMBTDMbbpbEfAe5J44L6NFbzXcyhriRZc3nMzHJh77yUmDNuPRyMv8VuZ4YxV3CnKCC5?cluster=devnet) |
| 126 | claim-winnings | S1 | `HPkVcGbv…` | 37.525942 tokens | [tx](https://explorer.solana.com/tx/4yDDu8fzeEtR62jFbL8UyhZDBWfCXBUCBX7sXWsYYWpkuGarBjrcUgFmg5UBUyHiH4RFZSQcjnEZQuaEy3QWQikx?cluster=devnet) |
| 127 | claim-winnings | S1 | `GdLSnHm3…` | 20.956898 tokens | [tx](https://explorer.solana.com/tx/3NiqFjoQ9HsSTgjvdXPi4edz1nhN4CBEfuc2CYB4kv4CSLimQJSpWg4wkR7kd2qJgbjEhCYi5PTZxASP5hQSnv7y?cluster=devnet) |
| 128 | resolve | S2 |  | NO | [tx](https://explorer.solana.com/tx/2rxXixH5p4NnzLnxhxc9pmjBYVJYFDTTVLfvfU9GYNSUkvbuBL5wTiVpgdyYrXy2iGL9wRbkmoPbqUQSp1YMSXk4?cluster=devnet) |
| 129 | claim-winnings | S2 | `BdcVmuVt…` | 28.911419 tokens | [tx](https://explorer.solana.com/tx/3v7vXq8syxXppuJ9Zms7PKevCappEdaSYie6zJTagqWNofLgw5zWdMycuhtrCTYdcPvWXgwEowCPKgMvuJFLR43r?cluster=devnet) |
| 130 | claim-winnings | S2 | `7c3pswdv…` | 24.30051 tokens | [tx](https://explorer.solana.com/tx/L6BCd9XnoL3rZuck56Vz6oPFbn8ssfWqMUuG33SDwmMMWgi937XkvaHt1xeJWjcq12XHoy5BfVP5q7e5bb5918j?cluster=devnet) |
| 131 | resolve | S3 |  | NO | [tx](https://explorer.solana.com/tx/3BHhVmWWY6ADxL3aiJTa9MZrQxFYNMW7YSoJbgX9rde2SyUEEWnLVtmxuKriCWMjxie4y65wnz3o9oJJEyWgXRbx?cluster=devnet) |
| 132 | claim-winnings | S3 | `CXLJPFjG…` | 39.958011 tokens | [tx](https://explorer.solana.com/tx/fUdQ7XofVaRzpW4tKvfyrfsysKafJgXJQJqSbtVnuQ4KUayAZuAvwDBfVcrgnr9fasv3J9R3jX7UD3pAP562WJY?cluster=devnet) |
| 133 | claim-winnings | S3 | `GXJWobmN…` | 15.400181 tokens | [tx](https://explorer.solana.com/tx/67CffoVosHvyAad2PyY89mwQdXsXJEgnJq6XVt94a9nTJMHDbfyh11YZkRvFXCzqBZ2xpdyYipLShj6sTLWWBCdS?cluster=devnet) |
| 134 | claim-lp-residuals | S1 | `A4mhVUUZ…` |  | [tx](https://explorer.solana.com/tx/3woaHG58x1zqBT8Aa64kQCtss1K4Ng3YGtB2J3w36CKx7qWJnfpT31jNE3ZxSRMeJQP6SZYRwbTBg9prPJMHTtY1?cluster=devnet) |
| 135 | claim-lp-residuals | S2 | `A4mhVUUZ…` |  | [tx](https://explorer.solana.com/tx/hKZMNVGP1J4dpxc7uN6gjZZEG417JPavkX16L6xCkAug2Z7pdm8pgNUyPcn8rDrTFQyXf88G3d9Dogp2jv7Pf8b?cluster=devnet) |
| 136 | claim-lp-residuals | S3 | `A4mhVUUZ…` |  | [tx](https://explorer.solana.com/tx/2CTXvg1qsDAzkfE5foxsN5X3bYAEB2GMXSE4fW4iTo92C18XtTtTbwtQzYTA8KDgqbVwJACUX9VRSL8Kdz35QXVe?cluster=devnet) |
| 137 | resolve | S4 |  | YES | [tx](https://explorer.solana.com/tx/Qaj5ySqhqpW6cSkhw1YnJVod2DT5hAVwCG4hUuURmYmbhT5wkyk4qU6XNkv9zr1PM32nvLTSUKjm6xteiqfkgS7?cluster=devnet) |
| 138 | claim-winnings | S4 | `4yY8LQPL…` | 19.716909 tokens | [tx](https://explorer.solana.com/tx/52gaUnPMCyiyAYEsjB95DkTdtkP4vmUY3oBgiHh1K37FGLVx5efDi8JJ8urSPZZcgZLSRLNYRCvWehKprNjQum2F?cluster=devnet) |
| 139 | claim-winnings | S4 | `CXLJPFjG…` | 33.947145 tokens | [tx](https://explorer.solana.com/tx/3UqeSUwfgWbxHKN5vDfYREbfAndHUoFgnirTJPaXG3Yf6pf3HiyuZC3zhBv62agDwBYv3b5qSEn38Sy8x2yEREgG?cluster=devnet) |
| 140 | claim-winnings | S4 | `7c3pswdv…` | 16.948522 tokens | [tx](https://explorer.solana.com/tx/W4Pg78MC4JsbzJoZqmuREcBA5p3ckibG5boQ4DCxDyZDyDAk4KzwafEPW4AWNcTNvvrh6iPVvKzJZ5qsMSFVYu7?cluster=devnet) |
| 141 | claim-winnings | S4 | `GXJWobmN…` | 37.28045 tokens | [tx](https://explorer.solana.com/tx/65ELcrqMXpdVzg2K96cwzLznPJ1RuYnyomiRBFGr1aXkq8VHQnBW2RMBYb8NQkwTW79ZLiesF7kTVbgJ76S8K9X2?cluster=devnet) |
| 142 | claim-lp-residuals | S4 | `A4mhVUUZ…` |  | [tx](https://explorer.solana.com/tx/67osa1bgfUapvMvNup2qBiSiCxCkV73HHRKww7aMBjMzdZNf8P5CdYmjTBUVdgGaeqSPVP9KnhC4iTrXyGzV3R6J?cluster=devnet) |
| 143 | resolve | S5 |  | NO | [tx](https://explorer.solana.com/tx/9QSjUHxM6ufoqkHNF7fSv2iAhDw7cuibyRywJFeg3UCeWMhXcjNyfNCPCLUuv4jQPbJ1wjNxw6zYSSvkDPAJT58?cluster=devnet) |
| 144 | claim-winnings | S5 | `4yY8LQPL…` | 18.011268 tokens | [tx](https://explorer.solana.com/tx/124uoEqB3vsJnaFwhSGLwkWVQmncQor6rPkoEfKiLo4Bcjyopb3WR8CXJNTfZURrfgVwwGVaEBw35JXrzP57JXQF?cluster=devnet) |
| 145 | claim-winnings | S5 | `7c3pswdv…` | 33.576276 tokens | [tx](https://explorer.solana.com/tx/TJE9mJJofrW6Ya3zdHBPfgFfMpnsa6NtJCL27pzaMgzJrmSZFRrbhUwputM2TFjLurMJUTpXD5xsaPzHy4Mtx1p?cluster=devnet) |
| 146 | claim-lp-residuals | S5 | `A4mhVUUZ…` |  | [tx](https://explorer.solana.com/tx/2Fy73gcmz5QDfCVvAK3vM9fEnKthsHHLSQy3Hno4eKD1RxD5gqps2eCKJ6LLsP6KL8E1dSLrbzsD8GpxniTr33ZR?cluster=devnet) |
| 147 | resolve | S6 |  | YES | [tx](https://explorer.solana.com/tx/4ZzSpSFdVkb1uFtDvi365CtUDXFhV59d5qir2SLkRh3jJ52ZQjhU5SAPXVU49S8F4T3gz3p4GXC9r7bgY56xwm2b?cluster=devnet) |
| 148 | claim-winnings | S6 | `4yY8LQPL…` | 40.31211 tokens | [tx](https://explorer.solana.com/tx/YoxFcBzYnqPmfWq3517D5pdt531eNkpYzRF6RVHtTXrCZvbRA4VBTC4mjibDzyeov7MrMkoj8X6aMbgmDfF3fpL?cluster=devnet) |
| 149 | claim-winnings | S6 | `BdcVmuVt…` | 25.711664 tokens | [tx](https://explorer.solana.com/tx/4xhUk1TvWByZ2L8S84E1PQ8pvYfNaAuh1AsvbmXQyAC8ieVS9LndQEtnAXUGLq4rC9bRzExjRBf5jVsgwRyfJ8gr?cluster=devnet) |
| 150 | claim-winnings | S6 | `7c3pswdv…` | 32.063156 tokens | [tx](https://explorer.solana.com/tx/2BXArMswoA81F8b3gswC5ggeynuBufwomethWPyVyVDW8vVhywfBYsx1pcCWBRrEDNqY4SknZCNiaZRNc6WWBjgE?cluster=devnet) |
| 151 | claim-winnings | S6 | `GcnDH8DE…` | 22.600641 tokens | [tx](https://explorer.solana.com/tx/2Rq4rMNQRK5gzY4WbvsAv6dbgNyFr1UbYm5xV7b2WqKEmV3wB91vqKsqpioFNZPWUSgbh6NoG9E8Mev6cZZbt8o1?cluster=devnet) |
| 152 | claim-lp-residuals | S6 | `A4mhVUUZ…` |  | [tx](https://explorer.solana.com/tx/3d77JWyGUyYfxMdccXhcCrbYaPd1PMAU4wbyRdoqt9PYXPfnNU46vBVsEwCUGafLgV6q3eUsYoYzowc6QCVcCw8u?cluster=devnet) |
| 153 | swap | L1 | `CXLJPFjG…` | no $28 | [tx](https://explorer.solana.com/tx/2KGWHKrrM1uWS2g5bW23mEDaCEGNSvR2gPyUCYM6ZszpEU4fLFxdUQ1hA9FWvzGjAoEqbHV6YeMxFamq7JYkVpSM?cluster=devnet) |
| 154 | swap | L1 | `GdLSnHm3…` | yes $17 | [tx](https://explorer.solana.com/tx/2tKuvTveBrHLuF53Rt168CX8RArbzbzt2pGVpi1Sx2whXi9v9euXPsXPzPckMCtmdV2DjcBtscGgtJ4jDpK559P8?cluster=devnet) |
| 155 | swap | L1 | `7c3pswdv…` | yes $33 | [tx](https://explorer.solana.com/tx/4deXhZgmfPzUmQXS9x4ai77W4BJiWAnEPbSVJHnQsEMKAxtXLHbgxA8Hp8M1SEMfVtgwhVB5YM5kdphK7eQ3q2ak?cluster=devnet) |
| 156 | swap | L2 | `4yY8LQPL…` | no $19 | [tx](https://explorer.solana.com/tx/2Ldikp4C4pMPNHQWiCRqrZuxB1xzrLduFB8GSUUNMPPLeQzJajg8E6QABJ4cnc5qELw5LpZRLpMKxzFcYMyA6te?cluster=devnet) |
| 157 | swap | L2 | `BdcVmuVt…` | yes $26 | [tx](https://explorer.solana.com/tx/irwGyrieyPEmxu5xxwayUUzurEB4ejdMjzrhhcX1Nx3ApQjZWrYpEdrGvoszLWMfqqXy7zH8gZ95iYEpa7JhqBr?cluster=devnet) |
| 158 | swap | L2 | `GcnDH8DE…` | yes $14 | [tx](https://explorer.solana.com/tx/22WviGYyE6NtgJmcsZhwfP1asR4w4UPBbHRt9R6p6GvMnFdN7eaEmgM8S2zmRwLDyPg9UQUYjmqsp6MwJTSrLQ1h?cluster=devnet) |
| 159 | swap | L3 | `HPkVcGbv…` | yes $23 | [tx](https://explorer.solana.com/tx/2QmBZJQwnN6QoECEfecB2wqtDWshqvjzxaAfnNTKrK6xZNmeq43kg211oTynG5QHzBbwDyfEgUdPtUJEyhk8QFAV?cluster=devnet) |
| 160 | swap | L3 | `GdLSnHm3…` | no $16 | [tx](https://explorer.solana.com/tx/B2X9XqG54fYr6JmzukA8dwauJecaK7zVRMPN11gfcHYsHwin5eM2UhssugmYYheSZDWNpbSxEsrZx94tFBAy1eF?cluster=devnet) |
| 161 | swap | L3 | `7c3pswdv…` | yes $29 | [tx](https://explorer.solana.com/tx/4iRpKtHa2pUuvqTEozyU2kUySrkcajwLqBccqZt8gXETBX1UNnpkrcV9o2psxuwjpHgvwS9q8M1nSaLe6uKyqWvn?cluster=devnet) |
| 162 | swap | L4 | `4yY8LQPL…` | yes $18 | [tx](https://explorer.solana.com/tx/5DWhcnVdEz7b8RVbtjwjDT6wPCbizFQpHJYa7gCVufohRFrxe6Qmcso2JVL1WkisGm8mjTYtcouSfwq1wvEjR8nX?cluster=devnet) |
| 163 | swap | L4 | `GXJWobmN…` | no $24 | [tx](https://explorer.solana.com/tx/dZ2Cu1z8wp5GH9e2PuxQLwXzwQzM7LcFkVpoDwHyjqPb4mkECJ1WYqEZaxJqzctUCzCKZ4gR27b5wimjtfAUdHP?cluster=devnet) |
| 164 | swap | L4 | `GcnDH8DE…` | yes $12 | [tx](https://explorer.solana.com/tx/3R2BHHDX5e8ZLgbFsfuH9emcEmF3GzCcMEUVtKB9gzvRnxL9ANdKPwLq2nWRMeqPF9vgrAzpEg2yXmWiVPuHuZeC?cluster=devnet) |
| 165 | swap | L5 | `HPkVcGbv…` | no $21 | [tx](https://explorer.solana.com/tx/3qPiAao4tpoS2hrHHGdE23kdAt4CsxiibJKcL4xSdN2LdAJRoJK3gtErnGWSXuZfLxrVRngA3Dpv9QAwKCYRLAPp?cluster=devnet) |
| 166 | swap | L5 | `CXLJPFjG…` | yes $15 | [tx](https://explorer.solana.com/tx/CACy62k48QCzUi5Cz2skZLwQxy9u7tZeV1QYNpg8sYg57FV6utmiyQ1Q5Bd3ZqeQZJYnfjxiiZhXpruK3e97viy?cluster=devnet) |
| 167 | swap | L5 | `GcnDH8DE…` | no $20 | [tx](https://explorer.solana.com/tx/4ErdqEnNF4CckhhGggQtysxb6EBz1v4hYmgwprXbgrgLrPcSJmjw3DarMgRVuG4Wjy9jUPzNW3xzEo5qKNGidgMw?cluster=devnet) |
| 168 | swap | L6 | `BdcVmuVt…` | no $17 | [tx](https://explorer.solana.com/tx/5YzWZe7eBqhqvgvcpXeVL9hQrCboRyAYZCCrnecSfwmCTA92jZkHDwFp5pYnWmXXgkBx1LkPtqaNMhg5aP186Vbi?cluster=devnet) |
| 169 | swap | L6 | `GdLSnHm3…` | yes $22 | [tx](https://explorer.solana.com/tx/5sUpxbYj2qM8xxzSr9PDEassSkdQEBZqqRSHTRyWyCmef9VNAnNuCjwp53LqznFSGi1gWVqpKXQ1Df5QEFLij3pL?cluster=devnet) |
| 170 | swap | L6 | `GXJWobmN…` | yes $13 | [tx](https://explorer.solana.com/tx/4nzDsPbfTQaMVDuyUwwASYHnDrNzFBQoxZ6PvyEKXcRrH2Lux6YFsuToh2Ye2a3JSrptqESSGi8JsvE8Fz3TbTqK?cluster=devnet) |
| 171 | swap | G1 | `GdLSnHm3…` | yes $4 | [tx](https://explorer.solana.com/tx/56twM8eKktP7zirZL38nBEXmcM74aEeWqnNp1qDedcZgpjt6bxZpgh98FkV22q8M7eh6JEyJAPfUf7Fa17xfCSz?cluster=devnet) |
| 172 | swap | G2 | `7c3pswdv…` | yes $6 | [tx](https://explorer.solana.com/tx/5eEdWiH7TSvH1WhYEfHVjQmBvfDT9L5xHhSKfm2qBQB9Qz3KutC7Wt6ieDJm6ZaZ1hb1VAT5wBvSSUkfqnQoCGWi?cluster=devnet) |
| 173 | swap | G3 | `GXJWobmN…` | yes $4 | [tx](https://explorer.solana.com/tx/2DoFXZq5yQZcpJtwo3CPUyG86SrQTgdL9G8dG6CFz9mqb4GuLAfCiTcVey6E7UJAsCgrRGAdr3GhQAwag7s4V3JT?cluster=devnet) |
| 174 | swap | V1 | `4yY8LQPL…` | no $12 | [tx](https://explorer.solana.com/tx/TE5ctPncXhGhTH7JTfGpPygfpR8vz19MZb851Zv2ccmZuSPGTiqUKHpi6KKa1DeEJouHecetxriG7ksggUKoGC3?cluster=devnet) |
| 175 | swap | V1 | `HPkVcGbv…` | yes $9 | [tx](https://explorer.solana.com/tx/2hjf1ANaKCGeEG8N5GbmHKE4ztJuinHx1Ya1Eqbbg7E938P1X3ivDWejr7aza8YCBrRAn4bTuQLcdSmHaawRwcjg?cluster=devnet) |
| 176 | swap | V1 | `GcnDH8DE…` | yes $14 | [tx](https://explorer.solana.com/tx/38V8k4hRhCEeDnmZ7q3s3hxWcq59i4eZ6xdHDijsw5PAmuYDampVPt2qdovbdZA3s46D3Rk9RCphn8JjFJYe2gZn?cluster=devnet) |
| 177 | swap | L1 | `CXLJPFjG…` | yes $6 | [tx](https://explorer.solana.com/tx/24AFz9nnW2PNh4f9vW7VJzCj5q1L5ymyJFVrDFKdv7ATQrm655n1HqbNCTsehj62R5UaAGTpN4PCZ9ABmdYv3kum?cluster=devnet) |
| 178 | redeem-pair | L1 | `CXLJPFjG…` | 3 pairs | [tx](https://explorer.solana.com/tx/4ZuoM2EaCASFWR5EqTT2UZ8QhN1pQuoLkrBX32HaBk112NdBqdVuoT2yXC3XZkddjbKPjxKgYtS5VMixVA528gjW?cluster=devnet) |
| 179 | create-market | J1 |  |  | [tx](https://explorer.solana.com/tx/3dPudJt1iuGxj38SvckPKDMKtuuas4F1hcKoZXr5chWrAYhgt46QV8yB8Ufrxmn7s75PZ1af3jPg3YczhkbnLQmC?cluster=devnet) |
| 180 | lp-deposit | J1 | `A4mhVUUZ…` | $250 | [tx](https://explorer.solana.com/tx/Jdvvzn5i3bNmpCiKKxi9x23GJr13Q1VZctsDvhLxARbMHvFRZjTrHATwDK2kkH8nM9pUoYrsxMURtpGYJYFvwKL?cluster=devnet) |
| 181 | create-market | J2 |  |  | [tx](https://explorer.solana.com/tx/jHbwPkC8jWhGwbHzbvCgrXYPp6eJwDoUmSo6GXJG83ki1Y6epuWP1PKxPtP3DVcppMqtejndX3BEWPQFfsKkkwj?cluster=devnet) |
| 182 | lp-deposit | J2 | `A4mhVUUZ…` | $250 | [tx](https://explorer.solana.com/tx/3R2Q5KpobiHUcjJn9QTTniJVgKGLTLnoF6u1FM2ziyLvvFnsESySkqdbu6UaZsLmpvNCGovg2R1bh4kdjSCt7XxT?cluster=devnet) |
| 183 | create-market | J3 |  |  | [tx](https://explorer.solana.com/tx/3hZNp8JW58a2ALd2449dg45QfbCXG5tYkc2a96GGFn1Fv798LrFVCspSwmbzGWeYScsQCpwzhwi2s894BYX1S8tG?cluster=devnet) |
| 184 | lp-deposit | J3 | `A4mhVUUZ…` | $200 | [tx](https://explorer.solana.com/tx/3LnfYvWiUt8fpvZ4Wq4ugGyak635BfJiuJCxYNmMMnp3xUVHXgkd5Zp6pYqKC2WdbHsVx9vdjkwxLcz1FKXNFVL6?cluster=devnet) |
| 185 | swap | J1 | `4yY8LQPL…` | yes $20 | [tx](https://explorer.solana.com/tx/3Fh1yyXMbXytnDxiJkKroGSrKy1TyZL39fxUiM3EerZDbiEgzMPoc2QkS4TtvhYcvmbRN4GNg1kEvR7V61frax4Z?cluster=devnet) |
| 186 | swap | J1 | `HPkVcGbv…` | no $12 | [tx](https://explorer.solana.com/tx/2ijFvMmcCr5fvDXwFCCFJTFdBVkFYRXLG5PmyiHYLuVcDrJisdU9KdQC3pX3BmRHQyocTJA1QtpfQCiJn8hQDknt?cluster=devnet) |
| 187 | swap | J2 | `BdcVmuVt…` | yes $18 | [tx](https://explorer.solana.com/tx/3BMihgRvoVM7ZRHXwJWSu8e3xNLSPHXncipFe73vb8AURok1yBbGeiC13kD8YEenGFeUYmBz1Nz3zcjReT7wZZ2m?cluster=devnet) |
| 188 | swap | J2 | `CXLJPFjG…` | no $10 | [tx](https://explorer.solana.com/tx/5bvhK5pybrNy28P8qaTUctxsXeHoiv4u3QGb1J7cSFmdD6xQ1cLGZD74syKa5SzKHa6QtUgDzLA1ohQ2JoDbDfKb?cluster=devnet) |
| 189 | swap | J3 | `GdLSnHm3…` | yes $15 | [tx](https://explorer.solana.com/tx/2XUpcN2MPdbbyiTajxhsPULtCwuBwfopLjHCLeZohjhaNMgDrWjEdYwEFVWwwL9A7bEoQpJtYtZw4vKpWWMcbeTs?cluster=devnet) |
| 190 | swap | J3 | `7c3pswdv…` | yes $8 | [tx](https://explorer.solana.com/tx/4N55TZshah2HxWK97HNyoNPkVDAq3kNePSRnUQjtTHzHy49gMAZbYRUbamFMw8CGC38nhUsRtY8MQqcVusm1BGBW?cluster=devnet) |
| 191 | swap | J3 | `GXJWobmN…` | no $11 | [tx](https://explorer.solana.com/tx/5TqqGXunBsCNJaHmaMPbUxepgcYVRRyxAg2ALJqDNVdVD4U5d4S55f4G6g7wSp8wuxTMosdTS9xD5qAusnajECuq?cluster=devnet) |
| 192 | swap | J1 | `HPkVcGbv…` | yes $1 | [tx](https://explorer.solana.com/tx/3sV1dGY8Xi7ksDUz844kdR43pdLShPruZejBcrK5Yc5Mkwe6uuoq72Wx2V4rW7dGTfgJALYsZwuuyhiSTNAY8RkA?cluster=devnet) |

Probe/test transactions before the traction run (custom-collateral verification): market `FFjR6KAz8DKB9wkMUxeN6VQBiAcyP5K6hZWinSKXcKfE`, guarded swap [cCKk7F…](https://explorer.solana.com/tx/cCKk7F9A5kSGdxkFwiJZNQmcZeQh8HVACecbZPEfpayqaj7Q9iU2hnr5DGoWvuS1gzEvqGbVc4KiRqmZoq42Tj1?cluster=devnet) (1 test-USDC → 1.941899 YES).
