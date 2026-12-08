# PerpGuard Pyth cycle — run log (Dec 8, 2026, devnet)

Program: `t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t` · Payer/authority: `A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED` · Second bettor/resolver (burner): `J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3`

Oracle source: Pyth devnet push `PriceUpdateV2` accounts read directly from RPC (Hermes needs an API key). Guards G1–G8 applied to every print (see GUARDS.md); settlement by on-chain TWAP; resolution cranked by the non-authority burner wallet.

## Feed

- Feed PDA: `Er6jDofrQyp15uGTixXPjJdNXjNDUdMUgZUb4kUVWUsv` (feed_id 20261208)
- Source: Pyth devnet push PriceUpdateV2 SOL/USD 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE
- On-chain prints at end of run: 16
  - 14:23:08 UTC  $59.7330
  - 14:27:31 UTC  $59.6500
  - 14:28:09 UTC  $59.7133
  - 14:28:42 UTC  $59.8150
  - 14:29:15 UTC  $59.7825
  - 14:30:18 UTC  $59.8833
  - 14:30:49 UTC  $60.0629
  - 14:31:20 UTC  $59.9605
  - 14:31:50 UTC  $59.9403
  - 14:32:53 UTC  $59.9026
  - 14:33:23 UTC  $59.8406
  - 14:33:55 UTC  $59.8431
  - 14:34:24 UTC  $59.8152
  - 14:35:01 UTC  $59.8530
  - 14:35:29 UTC  $59.9436
  - 14:36:42 UTC  $59.8605

## Guard decisions (excerpt)

- Accepted prints pushed: 17 · Rejected reads: 3
  - REJECT BTC/USD @ 14:13:03 UTC: G6 stale: age 171862s > 180s
  - REJECT BTC/USD @ 14:11:46 UTC: G6 stale: age 171785s > 180s
  - REJECT BTC/USD @ 14:14:59 UTC: G6 stale: age 171978s > 180s
  - ACCEPT SOL/USD $59.8712 age 28s
  - ACCEPT ETH/USD $1448.1378 age 32s
  - ACCEPT SOL/USD $59.6500 age 27s conf 3.84bps
  - ACCEPT SOL/USD $59.7133 age 18s conf 3.64bps
  - ACCEPT SOL/USD $59.8150 age 7s conf 4.01bps

## Markets

### Market A — SOL above $60.00 in 4 min? (Pyth TWAP)
- PDA: `6fAP5pWSxTW1ho1vQcbRTuJPj6c9Z7RcbwQL75U2MrpT` · strike $60.00 above · TWAP window 120s · close 14:19:38 UTC
- Explorer: https://explorer.solana.com/address/6fAP5pWSxTW1ho1vQcbRTuJPj6c9Z7RcbwQL75U2MrpT?cluster=devnet
  - Bet YES 0.08 SOL by `A4mhVUUZ..` (bet_id 17967392941) → claim delta -5000 lamports (incl. tx fee)
  - Bet NO 0.08 SOL by `J3abTtvD..` (bet_id 17967392942) → claim delta 159995000 lamports (incl. tx fee)
- **Resolved: NO** · on-chain TWAP $59.9887 (keeper local TWAP $59.9619) · pools YES 0.08 / NO 0.08 SOL · 2 bets
### Market B — SOL below $60.50 in 7 min? (Pyth TWAP)
- PDA: `A4Y2FfgDST3Vp1dcWXrqjtH2rFzohGPZJsB8HVMS9TaZ` · strike $60.50 below · TWAP window 180s · close 14:22:38 UTC
- Explorer: https://explorer.solana.com/address/A4Y2FfgDST3Vp1dcWXrqjtH2rFzohGPZJsB8HVMS9TaZ?cluster=devnet
  - Bet YES 0.05 SOL by `A4mhVUUZ..` (bet_id 17967392943) → claim delta 139995000 lamports (incl. tx fee)
  - Bet NO 0.09 SOL by `J3abTtvD..` (bet_id 17967392944) → claim delta -5000 lamports (incl. tx fee)
- **Resolved: YES** · on-chain TWAP $59.7359 (keeper local TWAP $59.7349) · pools YES 0.05 / NO 0.09 SOL · 2 bets

## Perp-lite

- Market PDA: `FYQB1njEUupGi3KzV4cDPsBdd1xdzDziYw3oA6VjstW8` · long 2× opened at local TWAP $59.8540, closed after ~80 s; payer balance delta on close: 30026470 lamports (margin ± PnL − fee)

## Judge market (live)

- PDA: `GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE` · SOL above $60.00 · closes 2026-12-08 16:36 UTC · TWAP window 300s · real bets both sides
- Demo: load this market address in the app and bet. To resolve after close: `python3 perpguard_pyth_keeper.py daemon 20 6 && python3 perpguard_pyth_keeper.py resolve GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE`

## Transactions

| # | Step | Signature |
|---|---|---|
| 1 | init_feed id=20261208 | [4ArsGaYZg3aGqdhq…](https://explorer.solana.com/tx/4ArsGaYZg3aGqdhqAyQFoDxsjpcfPvNExFtryR9Y3YJagYP9A5sQHRbHbmXkEoJNmxgK9cojpNs2dmj9jCWhixaB?cluster=devnet) |
| 2 | push_price Pyth SOL/USD $59.8296 | [RgxoPfod8G1yhgui…](https://explorer.solana.com/tx/RgxoPfod8G1yhguisNTp6kgHxh68J2ddxehYf8bGo5soy6RVfFSvyxj8rgbhDnL7NnnR59adWSGu9wwVzb389hR?cluster=devnet) |
| 3 | create_market A id=1796739294 | [26zzyohR8ZGsMz3o…](https://explorer.solana.com/tx/26zzyohR8ZGsMz3osEiJNk92Aa27M1pjvrQRJ2eiesPDz6VeUhVKJHTaACMgaeLAKRsnY5FQvbAYCsLaEC9ZRbQD?cluster=devnet) |
| 4 | create_market B id=1796739295 | [4WLRvHT4URPpWq9o…](https://explorer.solana.com/tx/4WLRvHT4URPpWq9oPAHMHdjdcUxn22QpLwbGZECiQ7CwQugeKEuaHDdeUKjXarKN2ZVwTbHofofoTTGyV7EtjfZP?cluster=devnet) |
| 5 | create_market perp id=1796739296 | [2QriaEtpwc4g5Srv…](https://explorer.solana.com/tx/2QriaEtpwc4g5SrvHd4w86myNaAtCcfHPzNFbjebmitrH6rZspvPS4oYib8Wm8hhS9RqR4xxFrm4rRjMJ2xn3Nfs?cluster=devnet) |
| 6 | create_market diagnostic id=999001 PDA Gu5nhmMA9GuFqamVjiFsLx6ztg4Att3T22N6Y6nHsxcu | [ZHYnUDzSFgD8xWDn…](https://explorer.solana.com/tx/ZHYnUDzSFgD8xWDnif6ZLZxp5LCjbyN3FGR5HZJa8KDh1nR1Dnygsz7LhTtvzpsW1mK7DxWdTuUzMrrY8ZqxuDm?cluster=devnet) |
| 7 | init_stats A payer | [2SnAk16xWjD9p9eY…](https://explorer.solana.com/tx/2SnAk16xWjD9p9eY7AJYydMSWK8tA4So6BSXGkeVs4YKgg7qxE9cuSkRAQhHx5CCMAxjpP2dRxD9yEQMsjPNjJRF?cluster=devnet) |
| 8 | init_stats A burner | [3qtCjTzwkSHctaRU…](https://explorer.solana.com/tx/3qtCjTzwkSHctaRU2Vjxf56fWJUFByshtPXaiTtaFkJYc7AdefBEhoN5f8R52LsYSq5sBxnHD1YjmRaNCCgDbgSm?cluster=devnet) |
| 9 | place_bet A YES 0.08 | [vSaqp3XbxuaoqJVQ…](https://explorer.solana.com/tx/vSaqp3XbxuaoqJVQxH1GJW13x2Hg9tJhvdQ6rM2ynWHyWni5U21o9wN9nQCF4W29HdMCLK2RBMED5EkWhoX9qNm?cluster=devnet) |
| 10 | place_bet A NO 0.08 | [3rXMUPMPzf5zbejA…](https://explorer.solana.com/tx/3rXMUPMPzf5zbejAGyCndHQ9m5sfEyDoxF96Z1GSQYanx3WdEKLjCuR1Q8UUhMvewfpKsFHjEcFVCVtaMp1ZerCS?cluster=devnet) |
| 11 | init_stats B payer | [3LzHyqoqVjFxJxoC…](https://explorer.solana.com/tx/3LzHyqoqVjFxJxoCKuUjnJgnvxG3c5iY4LFrQDduF2p7bxaFNjbiYhH28ngSn7YihgtWgBUDWLeqMhkKDhiSNyMe?cluster=devnet) |
| 12 | init_stats B burner | [57frwyoupAsBfqTd…](https://explorer.solana.com/tx/57frwyoupAsBfqTdJuNxvSKu8N62eFTDT7opLRB4AEKp3cxvtFkr8rhxdRb7ybLdpq9RHNYUAn7YGA2pFDfEkEz4?cluster=devnet) |
| 13 | place_bet B YES 0.05 | [634GjZftnCkamZvU…](https://explorer.solana.com/tx/634GjZftnCkamZvUX7tN8f84VVgSSKFke8wQxeYY23tG9h4wxEfD5Y9mYv1gejphEB2rmojg9v7zzR6uVnRz5i95?cluster=devnet) |
| 14 | place_bet B NO 0.09 | [pcQvYw3CqCz1zG1H…](https://explorer.solana.com/tx/pcQvYw3CqCz1zG1HsnA8nyLQbTWrvQMdK9S6aunpTPpAFu6RXcb88B8BgbFPXubURCy39GTZ1fvmKNEyxqywyx8?cluster=devnet) |
| 15 | seed_vault perp 0.15 SOL | [4megDFbbQCYNrMJw…](https://explorer.solana.com/tx/4megDFbbQCYNrMJwbbrwrU3q8q5EKTfMG65Q8oRxLiP5fXUMqMjVDQPPm8EwMPomj7x9ZghKkaDLKzLq5kj8y6KK?cluster=devnet) |
| 16 | push_price Pyth $59.7180 | [2sVFN9tbMebBq7hE…](https://explorer.solana.com/tx/2sVFN9tbMebBq7hEf5xYhXVmZAxGw5zMNqce754AsTJZe5qvpmaF2qVrBDEnHss9Yeb1Uc3Xic7RQotdDiBEVMaL?cluster=devnet) |
| 17 | push_price Pyth $59.7335 | [4egW1eCACmrtPNTL…](https://explorer.solana.com/tx/4egW1eCACmrtPNTL5GfwXB65buvByVYv8YqtSmeey2sD6tdUjBTrkUuLChkDVQrCVHKEiA8zAhp72PSzdbu7wxRJ?cluster=devnet) |
| 18 | push_price Pyth $59.7330 | [5VtikBqbQmfRN8LK…](https://explorer.solana.com/tx/5VtikBqbQmfRN8LKW4U6kavFibbKN6MzQxUFTj1Zpc9yPhae69Hnzk93VnPNmLuMgT8UrnA48Nrhkw2hyUe98AKt?cluster=devnet) |
| 19 | push_price Pyth SOL/USD $59.6500 -> 59650001 | [6Qzs477azm4KvTqf…](https://explorer.solana.com/tx/6Qzs477azm4KvTqf8eHN61GH7Eqt4fsahkocWzw6fZmKQjpfdvPXtqWPzZZet8YphLvbTvC5urTeEDc7bwaQ6VH?cluster=devnet) |
| 20 | push_price Pyth SOL/USD $59.7133 -> 59713279 | [2EQ6yrAvWjXE551a…](https://explorer.solana.com/tx/2EQ6yrAvWjXE551aP8tYrvhUhKYT5KCuSf7Hakxdr8U2gCPGanjfkY2twAdt5NimAizuzt7PGdN3qW7RwrmN4AZ2?cluster=devnet) |
| 21 | push_price Pyth SOL/USD $59.8150 -> 59815001 | [CAod8QxQxYRWmFy8…](https://explorer.solana.com/tx/CAod8QxQxYRWmFy8FEehVcwC6xwtcWEKxCWnYvL2CsppADyuegFXjAvtCkbXPWcsGuEgyBwwaU85UBTAecG5ZFs?cluster=devnet) |
| 22 | push_price Pyth SOL/USD $59.7825 -> 59782527 | [3xRdvvaJBjfSHVQD…](https://explorer.solana.com/tx/3xRdvvaJBjfSHVQD3d6Xk4tMmPNzACwadk1wGsg1rzPvSVye3SBV2ouVr7rZBvMLpTwvnTTXWJoBfBGeAsJVvTte?cluster=devnet) |
| 23 | resolve_market (permissionless crank by J3abTtvD..) | [4Vpm6VgYYTvJwKuV…](https://explorer.solana.com/tx/4Vpm6VgYYTvJwKuVfHKrDA6hC9BrekKEaCcqWjhGkciM9U9VhLSyG8xLk9cW95LpXMdN7xx9U7dhCr8bZj4JPdPW?cluster=devnet) |
| 24 | claim bet_id=17967392943 by A4mhVUUZ.. | [kbgpEUDGEHn3zbMh…](https://explorer.solana.com/tx/kbgpEUDGEHn3zbMhHADfuBzRhEF2mgGmdcRGu3pceasBTXjZzc7RyM6YhX16CnciVfJuP71Y1G7DVUC6yJgpiwc?cluster=devnet) |
| 25 | claim bet_id=17967392944 by J3abTtvD.. | [2VaWVMqbsipjbgUY…](https://explorer.solana.com/tx/2VaWVMqbsipjbgUYNfFaqyd8AEnXrrvpNYNobptP34AuxX2DFRc9YvsYLAkQ2kFCjb73tjtrsEAyQMGNHG7vAjT8?cluster=devnet) |
| 26 | push_price Pyth SOL/USD $59.8833 -> 59883285 | [3jL3gS5xyBGEUsCn…](https://explorer.solana.com/tx/3jL3gS5xyBGEUsCnMghzfEdGuUANZbr7para4xEN7k1mVEkAmYcWiVu3qH53qNub63Q9Fe3tTfnCSy7r4MrRvSW5?cluster=devnet) |
| 27 | push_price Pyth SOL/USD $60.0629 -> 60062879 | [2dMz1GRXs7f1nJJP…](https://explorer.solana.com/tx/2dMz1GRXs7f1nJJPyvwz3E7Wowu9Wrt5nQNrfVx4zHhAMK94jNJdKFYAAQxx9gZRJWR3Hy6CoSZUw7mx75D7a6QM?cluster=devnet) |
| 28 | push_price Pyth SOL/USD $59.9605 -> 59960508 | [4rcAMRc4DwkH5SE5…](https://explorer.solana.com/tx/4rcAMRc4DwkH5SE5WjDwexwJD8wS7t1FwyvGeW9vDdQGLWj2mNfaHgLVgkzAkpdiNUnL1qNuBfhYhPjj4eHeXsFE?cluster=devnet) |
| 29 | push_price Pyth SOL/USD $59.9403 -> 59940335 | [2qZ2RHa3ezZsnjPr…](https://explorer.solana.com/tx/2qZ2RHa3ezZsnjPrxZc1LGUQuZKTjUU79gVohztSCxWFJsbQfRQ9SL2Yxcm2x4uuhi947HA4vx4XjtyExZLoJ8YW?cluster=devnet) |
| 30 | resolve_market (permissionless crank by J3abTtvD..) | [5XyYELKfGMsFTH92…](https://explorer.solana.com/tx/5XyYELKfGMsFTH9249GAXVngUUqWkbpf359oytbixNUmiN3HgVtjoZ8Mo3Tozgt5YqNyz5aXa1Ssn1ZySegnEVAR?cluster=devnet) |
| 31 | claim bet_id=17967392941 by A4mhVUUZ.. | [HU8ujrvayB2qQ46L…](https://explorer.solana.com/tx/HU8ujrvayB2qQ46L8kKcFYqC6nFT7NdKE9boxp2MfYo1TFS2ze2einjr9EPbV2KBRacx8A4HhqLwDcb57nP993n?cluster=devnet) |
| 32 | claim bet_id=17967392942 by J3abTtvD.. | [5K7Ywu5p2Es3gN8U…](https://explorer.solana.com/tx/5K7Ywu5p2Es3gN8U9SgrKNBaMPCvBiWZrxQRoqRYN4AXE7d8vhsvgDiB49nYkiKhr7785CpvoNbWvvWeLg5dpKmp?cluster=devnet) |
| 33 | push_price Pyth SOL/USD $59.9026 -> 59902611 | [5eMUsd2TL2HTgoe9…](https://explorer.solana.com/tx/5eMUsd2TL2HTgoe9rpLZAWE1GLbJ1h5fu4ouG3fAaUYMqxYb1Es2FXYru2NCv8m6brGoYg67zch2MCH1Ua7eCgEE?cluster=devnet) |
| 34 | push_price Pyth SOL/USD $59.8406 -> 59840577 | [2g6X5U4HYXoViPXN…](https://explorer.solana.com/tx/2g6X5U4HYXoViPXNK8u6EWs4t9rJHwQD9hrqY1zA5ScBJoWg2byoVm8nhVvGjatga7X7pk3SVCgkqbApQyHo8gvQ?cluster=devnet) |
| 35 | push_price Pyth SOL/USD $59.8431 -> 59843058 | [2xARqcGbgJ5zxK8x…](https://explorer.solana.com/tx/2xARqcGbgJ5zxK8xFpXtP3A2xoEfqe4Zcw8NjJ6ZeSjx68iW6EEmmqHuUmaw8s8SeoKb1Gf1RJMzarcmJw9R5mSN?cluster=devnet) |
| 36 | push_price Pyth SOL/USD $59.8152 -> 59815191 | [2GZS6kUdbH9mfDvX…](https://explorer.solana.com/tx/2GZS6kUdbH9mfDvXz98U7PVZc6HksEn4dMGNmNFEW1KNN2SpBANdXUARgtBCNpkH4GawgjwFg9GXU4wvHVLpdLqF?cluster=devnet) |
| 37 | open_perp LONG 0.03 SOL 2x pos=1796739294 | [qLAgRU5KwYsdJCP1…](https://explorer.solana.com/tx/qLAgRU5KwYsdJCP1W6GAncikmZSNRU8MKh1WdHVxbmj54i5BtpjRPPoTPHh7tYQsxJL8kAbfbDqaPir6QcsJS3p?cluster=devnet) |
| 38 | push_price Pyth SOL/USD $59.8530 -> 59852991 | [3ridQoSm8BQYqX3W…](https://explorer.solana.com/tx/3ridQoSm8BQYqX3WUHwnN96eiTdgxSS4guLTKpuN9wbsQoMx5iwCHEN7zwhYy7AESjDABQ2HH6EZKCqQHDeV6Ljp?cluster=devnet) |
| 39 | push_price Pyth SOL/USD $59.9436 -> 59943602 | [5pKTpYdZgurQiG67…](https://explorer.solana.com/tx/5pKTpYdZgurQiG676wwrPFmxeMreYxpYpLRKqiAAcAtfposzx5dk5jh2KRFBhCRn3eCRivNaUF69WYXFAXZi6jSV?cluster=devnet) |
| 40 | close_perp pos=1796739294 | [5pcLnrqqZPKMwt8W…](https://explorer.solana.com/tx/5pcLnrqqZPKMwt8WowBkJFhTBULYfaqPnGhYiL7TiwNQ21cJ5aLDTzkG39sW41vtbvpG8HFtHe6QYnDzs2PbTyc9?cluster=devnet) |
| 41 | create_market id=1796739297 kind=0 'SOL above $60.00 in 2 hours? (Pyth TWAP)' | [4XRc3X9pEccSUyVR…](https://explorer.solana.com/tx/4XRc3X9pEccSUyVR93HmHtWkLznSSPTtHrt7PdKhr3nBCuvgyMgRoyZ3HfDkk7bzvJYDEYwwno8wn4AiRtuNHrTn?cluster=devnet) |
| 42 | init_stats A4mhVUUZ.. | [5mHHVwsgHLV5EDjc…](https://explorer.solana.com/tx/5mHHVwsgHLV5EDjcPnAteWiQXtejRSWJmx9RKwitVq4h3cLrvuiPRnt67AWti6PcHEkYovTKz2tZvWHd52XmUbnT?cluster=devnet) |
| 43 | init_stats J3abTtvD.. | [34Ciz5fRFToTXpZy…](https://explorer.solana.com/tx/34Ciz5fRFToTXpZyRpQSebofZQzWwdzdohrQnpfPTRD7eywL1HxiPKHGyyNA4Q8rScPQPadwtZVtStxoazAYXxnY?cluster=devnet) |
| 44 | place_bet side=YES 0.05 SOL bet_id=17967392945 by A4mhVUUZ.. | [Vf5gJMsAuA9f1W79…](https://explorer.solana.com/tx/Vf5gJMsAuA9f1W79Gwjg9V99qjYKiWpkTRksMYpR8KttHqMa2DRpXZoZcb4uFdAhPPUGSfeZenV77xfCxM4s3qR?cluster=devnet) |
| 45 | place_bet side=NO 0.05 SOL bet_id=17967392946 by J3abTtvD.. | [5xuUTSzH1hbqJxVJ…](https://explorer.solana.com/tx/5xuUTSzH1hbqJxVJxfpXcoGHTbwFmpSXEwhbFVdmj5H2Ew2RghEGT3U1gvHLQEFjXsWBcUuh9QfF52L7XFuQuomB?cluster=devnet) |
| 46 | push_price Pyth SOL/USD $59.8605 -> 59860490 | [2B13BkEBDyETYea7…](https://explorer.solana.com/tx/2B13BkEBDyETYea7xxAHmw7ePuc9tmuw1enASbER3SzEFt4VrhqP1PtnbDUp3hobz8FkWWUG8MoeVyhqeJ8dSs8g?cluster=devnet) |

Total confirmed txs in this evidence: 46 (resume run ok: None). Two earlier cycle attempts were interrupted (process kill / service restart) before completing; their confirmed txs are listed first and their logs are kept (`cycle.log`, `cycle2.log`). No tx is claimed without a signature above.
