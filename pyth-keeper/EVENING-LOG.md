# PerpGuard Pyth evening log — Dec 8, 2026 (devnet)

Program: `t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t` · Payer/authority: `A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED` · Burner (second bettor / resolver): `J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3`
Feed: `Er6jDofrQyp15uGTixXPjJdNXjNDUdMUgZUb4kUVWUsv` (feed_id 20261208) · Oracle source: Pyth devnet push PriceUpdateV2 SOL/USD `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE`, guards G1–G8 on every print.

This log covers the evening shift (16:39–21:00 EET) after the afternoon cycle in `RUN-LOG.md` (46 txs). Generated 2026-12-08 20:59 EET from `evening-daemon1.log` + `evening-crank.log` and verified against on-chain state.

## Judge market resolution

- Market: [`GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE`](https://explorer.solana.com/address/GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE?cluster=devnet) — "SOL above $60.00 in 2 hours? (Pyth TWAP)", strike $60.00 above, TWAP window 300 s, closed 18:36 EET (16:36 UTC).
- Bets: 2 total — YES 0.05 SOL by payer (bet_id 17967392945), NO 0.05 SOL by burner (bet_id 17967392946). No external bets landed before close.
- Keeper cadence: guarded prints every ~5–10 min from 16:40 EET, then a 20 s warm-up daemon from 18:31 EET through close (G9 at resolve check: 10 in-window prints, span 286 s).
- **Resolved: NO** · on-chain TWAP **$58.9984** (below the $60.00 strike) · state=1, outcome=2.
- Resolve tx: [`2ssosZeJe3wr95kjogpcxwesNrFqNJSSdxKkJcwPdeFoqF2URo173gaP6moridPzFsYaoDnnLPojDgrGnQ7EwTAH`](https://explorer.solana.com/tx/2ssosZeJe3wr95kjogpcxwesNrFqNJSSdxKkJcwPdeFoqF2URo173gaP6moridPzFsYaoDnnLPojDgrGnQ7EwTAH?cluster=devnet) — cranked permissionlessly by the non-authority burner wallet at 18:39 EET. (The evening crank's own resolve call at 18:40 EET reverted with `AlreadyResolved` (6016) because the burner-signed resolution had already landed ~1 min earlier; simulation failures pay no fee. Resolution is permissionless by design — first crank wins, outcome is the on-chain TWAP either way.)
- Claims:
  - NO winner (burner, bet_id 17967392946): [`4NxGQs3ezbEJxY8uk7iHRBgeN6EGJcgewgvjXCs6e2JHJr3tns2uivWmu7hQN5fQ35yQnze6FNxxxg3brzhr8KjD`](https://explorer.solana.com/tx/4NxGQs3ezbEJxY8uk7iHRBgeN6EGJcgewgvjXCs6e2JHJr3tns2uivWmu7hQN5fQ35yQnze6FNxxxg3brzhr8KjD?cluster=devnet) — paid the full 0.10 SOL pool (balance delta +99,995,000 lamports incl. 5,000-lamport fee).
  - YES loser (payer, bet_id 17967392945): [`REuhqdZCrAiP7qnb4kxAegqqAUsUGfNidsXmPo4DbWeiPy5UvUBX3brohhDMmTvAftQxKkV29JXmbvMSaAzqomh`](https://explorer.solana.com/tx/REuhqdZCrAiP7qnb4kxAegqqAUsUGfNidsXmPo4DbWeiPy5UvUBX3brohhDMmTvAftQxKkV29JXmbvMSaAzqomh?cluster=devnet) — payout 0 (balance delta −5,000 lamports fee only).
- Note on TWAP semantics: the program's `compute_twap` weights prints in the 300 s window ending at resolve time (≥3 prints, span ≥150 s), so the warm-up prints spanning the close are exactly what settlement used — no post-close price steering beyond the time-weighted window the program defines.

## Wallet care

- Payer balance at log time: 4.9698 SOL (started evening at 2.2406 SOL; parallel work also uses this wallet — never below the 0.3 SOL floor, no airdrop needed).
- Burner balance at log time: 0.1093 SOL (after receiving the 0.10 SOL judge-market payout).
- Each `push_price` costs only the 5,000-lamport tx fee; the evening's print spend is ~0.0004 SOL in fees.

## Evening transactions (73 prints + resolve + 2 claims = 76 txs)

| # | Step | Signature |
|---|---|---|
| 1 | push_price Pyth SOL/USD $59.8100 | [2YvUNPmCmjKq…](https://explorer.solana.com/tx/2YvUNPmCmjKqMnhRbPzKL5YtPQzqEexGBdJzp6F6mBY9YmQJRNEJL4a6DLeCm8Ei5S5qUnaBcrwnrADnN41JdBWU?cluster=devnet) |
| 2 | push_price Pyth SOL/USD $59.6371 | [3u8N8BvqeZxZ…](https://explorer.solana.com/tx/3u8N8BvqeZxZTuorPVrWmnKwE2HWz83CjbS2vNFcPJu2YNqroREUgbc6MyENGetCifRndvrzTjneDW7VAzW8mww1?cluster=devnet) |
| 3 | push_price Pyth SOL/USD $59.5600 | [2Z2TrJe5VGvV…](https://explorer.solana.com/tx/2Z2TrJe5VGvV4mV9T9Hjdno1h1AgiKMJZtGENHj6i48qasaoX2omsiUZdkyAqPxuEXqfpKNaGuTowbnq41AFCD3g?cluster=devnet) |
| 4 | push_price Pyth SOL/USD $59.6040 | [5w8ZvVMF9SL8…](https://explorer.solana.com/tx/5w8ZvVMF9SL8RNofdTGyxfRwG7DaM2beZNBBhAVi1mWEseWiN3HzD4J2ZMYSUfBcQ8yFstikimFbTkRQu7yiTV5A?cluster=devnet) |
| 5 | push_price Pyth SOL/USD $59.6036 | [2e7moq1zXH7U…](https://explorer.solana.com/tx/2e7moq1zXH7UF75UHrp8BnPYtSMupcb9Pwhp71Hw1XEJoSUqnP1CN7RYJy8bG5mwMf8B4MA8Ky2pyRfBLzXzKWPS?cluster=devnet) |
| 6 | push_price Pyth SOL/USD $59.3565 | [2HaJP2PZ9rkG…](https://explorer.solana.com/tx/2HaJP2PZ9rkGXeuBwkfTjf1hs8CNAAikLJHg1jkhugEYecnfrBdLmD1pmxnNG84bf7ChPDeQDZpd6hJ4YTR3whyj?cluster=devnet) |
| 7 | push_price Pyth SOL/USD $59.1532 | [3M5Gmrm9Wj6K…](https://explorer.solana.com/tx/3M5Gmrm9Wj6KVSxmng8nJ6wP5oVnmNqWCW6zikaPFbqND9mZzQGjejC3Zb6pBe3jwHpBfYRTenPzD2ZFWNPBn8XY?cluster=devnet) |
| 8 | push_price Pyth SOL/USD $59.1580 | [666iA94sjBAk…](https://explorer.solana.com/tx/666iA94sjBAky1SHDfkX7raGBQysJqnqH5axWuL11EVkBBn6zd2i6v3KhZriVen81kgergMn8B5j2scxR6NUpXBg?cluster=devnet) |
| 9 | push_price Pyth SOL/USD $59.3572 | [3NyxjP4Qe8jR…](https://explorer.solana.com/tx/3NyxjP4Qe8jRGVXwr4wbE2rH2SoQMQPq5rfo5C1mRPF6grSx3iXWTfyw2tDL3WjJDCCE6y45WAKds9d2S97dpPYF?cluster=devnet) |
| 10 | push_price Pyth SOL/USD $59.3003 | [F4pFZNsd2ujR…](https://explorer.solana.com/tx/F4pFZNsd2ujRecihx4fp7A5AC7BRovrATrhCc47zXxf4hxGRRxSBortRT56E36pPvCK3wZhXHe1Jaf1mrjDjk1k?cluster=devnet) |
| 11 | push_price Pyth SOL/USD $59.1450 | [2RSJt9Ue879F…](https://explorer.solana.com/tx/2RSJt9Ue879FyfMV5rSHG9kLD3D4StpVeh8vhXJX8uznWW9SvGDpwMKhqvGEuaX7DfSc8LRPsR6BhSK64V1xe63Z?cluster=devnet) |
| 12 | push_price Pyth SOL/USD $59.0493 | [2ng6PKyQ2cew…](https://explorer.solana.com/tx/2ng6PKyQ2cewLyT4AzEXNTuEApiA5AcYrhwzBCD9pUPqR1MBTpX2ZBuswXmiCEBWTv25EURQmAHY2gDURFcTRNi7?cluster=devnet) |
| 13 | push_price Pyth SOL/USD $59.0826 | [mcfVQwggj1vn…](https://explorer.solana.com/tx/mcfVQwggj1vn1AYXVN2wv5M4itppsnmeXAHM1o5HBMzQoUCTzDtTm9EtFJWpo6cxpEpDmwwGiy9VnAz2wYwFCRT?cluster=devnet) |
| 14 | push_price Pyth SOL/USD $59.1286 | [3rZQWLck9oLT…](https://explorer.solana.com/tx/3rZQWLck9oLTzFWD4UjfGHmtYJy4sfSaF73kc3ARDBQn3tnm65xBZ3hCho8oa2jvrRnNWfYA2jyAZKs2nB8v39Nn?cluster=devnet) |
| 15 | push_price Pyth SOL/USD $58.9894 | [3poQTte3hdFY…](https://explorer.solana.com/tx/3poQTte3hdFYLQGzu3jrE9bVjVfxdfBKNmxobYa53BjWf2AbbJk1Mw1dALvsk83bvFZzgiMMQEzSPZoR5Joqf5M4?cluster=devnet) |
| 16 | push_price Pyth SOL/USD $58.8005 | [4ceFa6FpcoT8…](https://explorer.solana.com/tx/4ceFa6FpcoT8btegaW5hoyx6VmVRMxTk1PFgD7fr4raQNNe3CopNkCmdHF9iLfZeJSz1GPe7w7XebDxyBajFaJTx?cluster=devnet) |
| 17 | push_price Pyth SOL/USD $58.9038 | [3GTcy7DSyz6q…](https://explorer.solana.com/tx/3GTcy7DSyz6qR9DqDtx9iVUyxrxy3qhpf6sm5qXHDyBS3Mi3UEBcoHE9v5z9VEQARfTP7ov8Fk2hvcYY9PXHtNNL?cluster=devnet) |
| 18 | push_price Pyth SOL/USD $58.8448 | [2pK6FAU3ZZgz…](https://explorer.solana.com/tx/2pK6FAU3ZZgzWZL4y6ZZkG9rhJUmnug5FfMcT5bpBzvZvriiRf6fAAJLj7AXsm4GxLYn3kLUAok3TH1YbB4Yn8jk?cluster=devnet) |
| 19 | push_price Pyth SOL/USD $58.8058 | [34RHa2ymjPXs…](https://explorer.solana.com/tx/34RHa2ymjPXs7HEQq31qZbMkpUUSUNsB37Es9CDNn38aqpVCfQJikZafZKBhb4Pdfnj2xCC4ZSQCpUQ8a8CRW5Ku?cluster=devnet) |
| 20 | push_price Pyth SOL/USD $58.7248 | [v4mjdaYsGKZ1…](https://explorer.solana.com/tx/v4mjdaYsGKZ1aCM5Vri7xZYtpHsUUusJDdQ3VerLo5hqXy8WMT7EQrcxRo87HRocBtYTtYuHAqwiT8rXxjfdW59?cluster=devnet) |
| 21 | push_price Pyth SOL/USD $58.9540 | [3JsAzUV1LUr7…](https://explorer.solana.com/tx/3JsAzUV1LUr7FHaovEipSPzJ1ckzoSywLd2Y1C1PAPZZKJ2QPqifVnvW6arhwFL8CnFgEvUoMA9tpWe1CZXtzeLv?cluster=devnet) |
| 22 | push_price Pyth SOL/USD $58.9433 | [4vZkUSWRi3ak…](https://explorer.solana.com/tx/4vZkUSWRi3akbHkj7VzaW8q4jg7w2rbmp3BL8opwNQ9KhxmgMCRjURiQD1gh1Nqew2EzkbM1hAboVZ6HGVj4hve8?cluster=devnet) |
| 23 | push_price Pyth SOL/USD $58.7400 | [3ZLQg1NaHYT8…](https://explorer.solana.com/tx/3ZLQg1NaHYT8rcpD4n77ZdvpKnBXuKgxGBUKHZc7VrhwtnGFFm3we7ePmTa3hL1EF7c1S71r6yUgS5HKmkezdkz5?cluster=devnet) |
| 24 | push_price Pyth SOL/USD $58.7546 | [8Kb1Ki3p6XsE…](https://explorer.solana.com/tx/8Kb1Ki3p6XsE8wetRGjguqmHU6YjgD99xLVwRVjvRDhbunrs2yV8aqd24mVNcs6vesbpEVvWuotoCMF7F8ekKCV?cluster=devnet) |
| 25 | push_price Pyth SOL/USD $58.8379 | [2SKn2kMTPu74…](https://explorer.solana.com/tx/2SKn2kMTPu74hm82sefwm8urBa2VfnEZdKsEPHj7mAda8FsevbA38Q2g9ci9qar55x1tqicHQqTLfKPPGdT23G4c?cluster=devnet) |
| 26 | push_price Pyth SOL/USD $59.0269 | [bPZxu1oSUreL…](https://explorer.solana.com/tx/bPZxu1oSUreLQ7C7uSvrMY4P2y9F3f5iP9mAbXJfRRk5ju48JQUU3wAYhNgMT8skZ2eVimoNSocQCA3DnxzUtsX?cluster=devnet) |
| 27 | push_price Pyth SOL/USD $59.0663 | [Y26iux2WuANe…](https://explorer.solana.com/tx/Y26iux2WuANeDj5mNSrKcfLVpYKWTbJsczzzjmdYEA9TbogPUJY4QkuGrpW24cduuJt6eTmLQt99aqGbtBUPdXC?cluster=devnet) |
| 28 | push_price Pyth SOL/USD $58.6700 | [3zKrLH6eVMtS…](https://explorer.solana.com/tx/3zKrLH6eVMtSf4LUgom7kXWKDCuAYUrh5yKycSTwCA11JzDMih6nzV8H3TBJwxZeVjC4V8PDQHps26voW35HcsPK?cluster=devnet) |
| 29 | push_price Pyth SOL/USD $58.7118 | [4BJrZbhCwyXh…](https://explorer.solana.com/tx/4BJrZbhCwyXh2ff7euRxYPU3EwAeeasj76C3hxCtK51Sb494VWnBjmQDURcp2mL1k74ifqo6wM4tyKhEf5vFQ31m?cluster=devnet) |
| 30 | push_price Pyth SOL/USD $58.6504 | [NdVxs5y7VSXJ…](https://explorer.solana.com/tx/NdVxs5y7VSXJWGwmRgREBYoXm7an822fjZd6Wt6b8aDtSpKSV9A4oTiY587CwsMFdd4j2szEVvbeaQW3yAKqvnh?cluster=devnet) |
| 31 | push_price Pyth SOL/USD $58.7278 | [dhSCFjX3n64x…](https://explorer.solana.com/tx/dhSCFjX3n64xP6hDgAxqdyhdqrzrxDHhxDndCmA7AZ6yy5bnX4EcLDK4Gut4WCH2bhWGoNGpJ6TqU5PEQquGiwo?cluster=devnet) |
| 32 | push_price Pyth SOL/USD $58.9841 | [46JazTSLmZk3…](https://explorer.solana.com/tx/46JazTSLmZk3gv1AbAZEi7X4oQB2ujirb8WihbCaQEHsQE56AuLatTjZfpSMv7c2vrQDdncQByPeGQYb2yHg1U6d?cluster=devnet) |
| 33 | push_price Pyth SOL/USD $58.9106 | [3L3aFEgJrQHB…](https://explorer.solana.com/tx/3L3aFEgJrQHBy4B8xpeQbqf3S5Dgc5DxTf7SipT3ajSQ89gCib4w8i6Ks7wbhNCfYXWU5Xx73x9gSeYiYE5dWj1L?cluster=devnet) |
| 34 | push_price Pyth SOL/USD $58.8958 | [5ZpSJ7uaawMq…](https://explorer.solana.com/tx/5ZpSJ7uaawMqggAw164FxCeBRf5gWgf8rsCFt6yGrn1xHjbi65BNXkLptBWEazX1SwRvjC7X1gtvUHoLTYF8rNGF?cluster=devnet) |
| 35 | push_price Pyth SOL/USD $58.9237 | [5CU5sgm6RRsn…](https://explorer.solana.com/tx/5CU5sgm6RRsn7eyRsieW1X4vtvdJ5mAjQpHKpZy3yTFL8odDBMD3rLFgFXa5DLqJvDQUYMUKiHSd3i2Xo5YhWfi6?cluster=devnet) |
| 36 | push_price Pyth SOL/USD $58.9877 | [5u984haSkpdz…](https://explorer.solana.com/tx/5u984haSkpdzAi1rhvzuBacdEje7mESoXDjhTW3wg4Uen9KN98wUkwBZ751YAUaEgtNX12vzs6DLTwf2ghvt9JGg?cluster=devnet) |
| 37 | push_price Pyth SOL/USD $58.9281 | [45BMmkYKguao…](https://explorer.solana.com/tx/45BMmkYKguaoKH4NrJrRc8puby2FUtBTwqpRXjVxaVw6Pus3RCsJ5eVaHUpGWNJqWDc9KDSCrBdqXKE9Tjt2swvk?cluster=devnet) |
| 38 | push_price Pyth SOL/USD $58.9481 | [63RLXhi76Q16…](https://explorer.solana.com/tx/63RLXhi76Q16NkGLMsxR5USg99YHNRL66h7k39ZVFHS4KmNQj2mAqM27NSWQwkNnDUSYPWEqJPHicJbZiVZfAsHH?cluster=devnet) |
| 39 | push_price Pyth SOL/USD $58.9706 | [CHBKiHsRstLK…](https://explorer.solana.com/tx/CHBKiHsRstLK1Zg4pkMTdW3Vo12RjRXiWcjmqezg6yHthVCkMnXLn8TFR2ZxBaCMNoQc7aR2zGQp8xfbszbrXue?cluster=devnet) |
| 40 | push_price Pyth SOL/USD $58.8999 | [3D1EcMtNb7vg…](https://explorer.solana.com/tx/3D1EcMtNb7vgYagsaaFSJJPTWvh7Z5Bnj4WJsQYRX87uWJZrcpGySputgYU7k4DUwMuvDcCjeZNo7sx1VHrgqCgV?cluster=devnet) |
| 41 | push_price Pyth SOL/USD $58.9757 | [4ZTVGfMJwu1A…](https://explorer.solana.com/tx/4ZTVGfMJwu1AtkCCzKCxc9ac9oygJRpzAwTSDUFmaLtwzLMB2RvaSaB2xuvnHDRUc1TYBq27FmMngxPrHGznD4t1?cluster=devnet) |
| 42 | push_price Pyth SOL/USD $59.0091 | [twBj2UVioKKq…](https://explorer.solana.com/tx/twBj2UVioKKq23ESKrqAq1vPfvMgGhbhsFWmDrxup8JRpyskRomPNi8U4cmD4iCuGbH6ubxVW5tCRogaUDa9kyv?cluster=devnet) |
| 43 | push_price Pyth SOL/USD $58.9691 | [reBmSvS3h3Cv…](https://explorer.solana.com/tx/reBmSvS3h3CvmNjbReVbcgDKgQouSS3fnL9aof9AP2zxbjTnhqkpNjpTkcywdra7JMtGqh28VHk9QSCKdkjbNUZ?cluster=devnet) |
| 44 | push_price Pyth SOL/USD $58.9450 | [4wyx7mngabZp…](https://explorer.solana.com/tx/4wyx7mngabZpcSLJuXm3MfZhb4ByVTB5vis6UkYx8PaiiXYkVZcKGt4bgo8ywKWjwwjqvna7JJn4abuipUdmzKPb?cluster=devnet) |
| 45 | push_price Pyth SOL/USD $59.0097 | [3S3kWcxs9be1…](https://explorer.solana.com/tx/3S3kWcxs9be1zCXH9DS91yU6DHDCexUxgjp8Gh46a5L6DEfaiPhM58pp3A2uip95gqF4Y72vC4Ejc4b6MPXe1MWM?cluster=devnet) |
| 46 | push_price Pyth SOL/USD $58.9425 | [23R5822ooWtK…](https://explorer.solana.com/tx/23R5822ooWtKheNFTrc2S6fcFLh9XfSkqNuJMtb9tSU9L4baWnUUSuWyD6NYVqLLbdWHFYkHofqb5Kcs9DAMrcCV?cluster=devnet) |
| 47 | push_price Pyth SOL/USD $58.9988 | [3NTrZ9aEMfEh…](https://explorer.solana.com/tx/3NTrZ9aEMfEhLvRYsuq82JvipdPMp6QnHWZLkaagqinbNr3oNJvPG7bsRXqgiuouhG3hjiRwWHxXoJ4p5DVu9ymi?cluster=devnet) |
| 48 | push_price Pyth SOL/USD $59.0198 | [KKM9SvUmWBTL…](https://explorer.solana.com/tx/KKM9SvUmWBTLMpRTjU3gZ7npfLQNC6EenwU2LcNL1QwbN55gDFh6hTeVWuCjJKE8rapTSEbNxnGGVhXVh1xYG8C?cluster=devnet) |
| 49 | push_price Pyth SOL/USD $59.0188 | [3vPwENRNse9J…](https://explorer.solana.com/tx/3vPwENRNse9JNqr8o9G7MiVkKaUtqrDPY9iAGsEeFYP17YrVdTj9JFTYrXyrRJ8bKzVwGJ4Mb9mWksGbhA8hYPc5?cluster=devnet) |
| 50 | push_price Pyth SOL/USD $58.9997 | [4XQy8RtMJRkv…](https://explorer.solana.com/tx/4XQy8RtMJRkvExztwbWCanADca5V7HoRgVWrS2cZDSgAD4MdPnNSBAJ3oFCMang985V8m1dwBZYPXg5Qg8z3Rz6a?cluster=devnet) |
| 51 | push_price Pyth SOL/USD $59.0300 | [3SWTj475brw3…](https://explorer.solana.com/tx/3SWTj475brw3UdqaFabrePG6cU2NubEwgqXArmWpGoSyQCKfd9ewd3uQLyBpFej2WtokkEseBYN2gNy97P9CPYza?cluster=devnet) |
| 52 | push_price Pyth SOL/USD $59.0712 | [LA44mS1dqYqZ…](https://explorer.solana.com/tx/LA44mS1dqYqZqipA4rxe6XPEpSGZJgRuRZwSHEhKwzEtrsjFrQ3r6rAyTQ8CUnkW2hZxGBbrW43DtssFSE74GHE?cluster=devnet) |
| 53 | push_price Pyth SOL/USD $59.0980 | [5w9iBDnFu9hA…](https://explorer.solana.com/tx/5w9iBDnFu9hAExiL5gyhKt7Xag5XyMZ49tgj2p8XG84fYf3NS2gXkKujjtkiVgQDSkDEFtqpwJQY2MfAA1ojYtvV?cluster=devnet) |
| 54 | push_price Pyth SOL/USD $59.1478 | [5GECVi9eMgX2…](https://explorer.solana.com/tx/5GECVi9eMgX2KCahGBRZHmcFpZ6MyTgn5SZaCr9tNXHmf6CmPCjzC2NGqN6cud3ge33SFjrhQWanRE8oAEg2SvGH?cluster=devnet) |
| 55 | push_price Pyth SOL/USD $59.0057 | [w8YR3FbBRxi7…](https://explorer.solana.com/tx/w8YR3FbBRxi7udULPhz4bjmXy9ZZqSnMZaQFsKydaKGrrKBxUoWLgGjwLchFP3UTgDGd5SoBX9mKnJS7eSpedQd?cluster=devnet) |
| 56 | push_price Pyth SOL/USD $59.1156 | [5z9W9Mo8mbba…](https://explorer.solana.com/tx/5z9W9Mo8mbbah5xqCWYgviKUUm2AwdhKEocyuupuYJiSZbaCxCKnoaayjE5i3q1fUu3R2dCFhA3Pp2eDigxceMjc?cluster=devnet) |
| 57 | push_price Pyth SOL/USD $58.7987 | [3HJeoDnMYooL…](https://explorer.solana.com/tx/3HJeoDnMYooLZ36jwPQz3DP3zVkZbbjFyvocsE9PPeF1vRrcmYrRc3j2GDFvMdtm6aNkaB81nXdBkDqAGy9tLQ69?cluster=devnet) |
| 58 | push_price Pyth SOL/USD $58.9927 | [2hVqwvpVAqmx…](https://explorer.solana.com/tx/2hVqwvpVAqmxmGiX6BvVijQ3W1PcJYucM25vL1LaqzdZgxBXqW3gTk5qrMpmMCLemvw8jbYqWwC6aTdQsqVuU9gT?cluster=devnet) |
| 59 | push_price Pyth SOL/USD $59.1328 | [R27Q7wJLBDZJ…](https://explorer.solana.com/tx/R27Q7wJLBDZJ8myF4kTMkyq7JHkrnz9MvmX9n4rcT5Es6YhWKfgKX5v7iuvCuM39WJLnCSEkgbnUpjstU3SR7dy?cluster=devnet) |
| 60 | push_price Pyth SOL/USD $59.2831 | [4DoU55nPERb5…](https://explorer.solana.com/tx/4DoU55nPERb5KNtajstvvXpuYVNY8RukZ1gVUUGp1F4HjM3dncATiK1dXXGd4Cvsw4wjSux2wv1ivjDcjgEHsGra?cluster=devnet) |
| 61 | push_price Pyth SOL/USD $59.5758 | [4FtsqExeJRTB…](https://explorer.solana.com/tx/4FtsqExeJRTBDN5V73ZZqtZLn1hFkzzC1q4Q8iQeFaTwL38AZftJQ4n3fqXgt2tC9gDDDtZa3ksZyG4fzfjNXkc?cluster=devnet) |
| 62 | push_price Pyth SOL/USD $59.5482 | [ERy7ZdBBGkpv…](https://explorer.solana.com/tx/ERy7ZdBBGkpvPsYh6G57FDe8o6p4kCmYviursWFA5N94gjRhzr2pzwHtnqd8MAFmEgE2wnyyZ1Ba3Mi3eCCEVYw?cluster=devnet) |
| 63 | push_price Pyth SOL/USD $59.6642 | [339jTMpg63ms…](https://explorer.solana.com/tx/339jTMpg63msy4NgU9akhuMkEzLhDkSxSn4FTvDsLSt32v85d6PZVzS7NPzv2woeJSnLTKfaBtEccdW7gNBWCp9H?cluster=devnet) |
| 64 | push_price Pyth SOL/USD $59.6889 | [22mKMNkpDGCL…](https://explorer.solana.com/tx/22mKMNkpDGCLpyQi3au8rhnLDsFxBcUMmJ6ZCM2YJ4q2oSYcQoPALrfFSvkTPQK7ejGMKFwr4pz8vAgmXGZdcqfv?cluster=devnet) |
| 65 | push_price Pyth SOL/USD $60.0350 | [5cyAmjnBKUdQ…](https://explorer.solana.com/tx/5cyAmjnBKUdQZDoScE24dqQNNHrb3tkups4xwPL4KBStsztJe6eQihRfnupb3iwTQrJocQzMXmL7q16wcSmZCbUp?cluster=devnet) |
| 66 | push_price Pyth SOL/USD $60.8217 | [3bK2wMwB5FSC…](https://explorer.solana.com/tx/3bK2wMwB5FSCPfMPnLcGjEMmPrXgnypRBZ69fV9ehF8gz8Ha4HPWRFfc3GZntN35sJaogWT83oQ4yafR7UJkbDEA?cluster=devnet) |
| 67 | push_price Pyth SOL/USD $60.7757 | [2SiH55UR19ef…](https://explorer.solana.com/tx/2SiH55UR19efe1FhdvGD6PHSVQTNANpbmxa61HjF83QeECiQMRamENJCPZ2JFnEUFBjpEXpyoDSEVerETN72vWxZ?cluster=devnet) |
| 68 | push_price Pyth SOL/USD $60.8835 | [zvYBYbjNbVRX…](https://explorer.solana.com/tx/zvYBYbjNbVRXj7baSSnwLyXyMGNRQEyn1bU57thsHuSS61hHTrZUpPeJKHzvqHhRDw5DY92f5DSzqvVM5a6tgtQ?cluster=devnet) |
| 69 | push_price Pyth SOL/USD $60.7620 | [4xFBfoBD5BZ3…](https://explorer.solana.com/tx/4xFBfoBD5BZ3ytsvkPn9VrhWpkMSdKAf1P736Kt4RPuf8yV4cyNQvRmWDox9aeSQegscoVkgecahgpSuzjzsyU4C?cluster=devnet) |
| 70 | push_price Pyth SOL/USD $60.9721 | [vjJqNZ4UniBm…](https://explorer.solana.com/tx/vjJqNZ4UniBmHi8WkghkGfDfeCTQ8AqssdsZAmZSVNR4quNr9jECvNLRd7UUpbDQey9zTWkenScpTFQb2cLbHd1?cluster=devnet) |
| 71 | push_price Pyth SOL/USD $61.0363 | [2iWmMfPSt2EY…](https://explorer.solana.com/tx/2iWmMfPSt2EYuuNtypf8AeZSazuNkLNRRFTrK3MXhHsBzb5Yxgfei5nBfmhuMZxwKs6cAoKro2debsScxSwudMP?cluster=devnet) |
| 72 | push_price Pyth SOL/USD $60.6649 | [55NJWSC1YLQ9…](https://explorer.solana.com/tx/55NJWSC1YLQ9Ahq5gQZcaGvXjbJcP4Tp6ffxua8FkRpyTgJ9u6BbTYggkoLaZPXkBUrBLgmdsQh8gTRuoJSe4F7E?cluster=devnet) |
| 73 | push_price Pyth SOL/USD $60.6546 | [5sQX2uMHnk14…](https://explorer.solana.com/tx/5sQX2uMHnk14ueozZ91gb1337NXWVUSEeJ3iRNWVxftqUVEVjdJZtKehRZntSbADR39v9GBrnTvHJYdnpC5qGtu4?cluster=devnet) |
| 74 | resolve_market judge market (permissionless crank by J3abTtvD..) | [2ssosZeJe3wr…](https://explorer.solana.com/tx/2ssosZeJe3wr95kjogpcxwesNrFqNJSSdxKkJcwPdeFoqF2URo173gaP6moridPzFsYaoDnnLPojDgrGnQ7EwTAH?cluster=devnet) |
| 75 | claim NO bet_id=17967392946 by J3abTtvD.. (winner, 0.10 SOL pool) | [4NxGQs3ezbEJ…](https://explorer.solana.com/tx/4NxGQs3ezbEJxY8uk7iHRBgeN6EGJcgewgvjXCs6e2JHJr3tns2uivWmu7hQN5fQ35yQnze6FNxxxg3brzhr8KjD?cluster=devnet) |
| 76 | claim YES bet_id=17967392945 by A4mhVUUZ.. (loser, 0 payout) | [REuhqdZCrAiP…](https://explorer.solana.com/tx/REuhqdZCrAiP7qnb4kxAegqqAUsUGfNidsXmPo4DbWeiPy5UvUBX3brohhDMmTvAftQxKkV29JXmbvMSaAzqomh?cluster=devnet) |

Feed state at log time: 16 prints in the 16-print ring (latest $60.6546). Full price range this evening: $58.6504–$61.0363.

## Demo + README work this evening

- Demo Pyth patch applied to `repo/app/index.html` (guarded browser Pyth fetch G1–G7, CoinGecko fallback, Pyth-refreshed auto-push, live Pyth stat next to Feed TWAP), syntax-checked, node-harness verified against devnet Pyth, pushed (commit 15412ab10dce) and confirmed serving at https://2t2ot.github.io/perpguard-markets/app/index.html.
- `pyth-keeper/README-SECTION.md` merged into `repo/README.md` (Pyth slots filled, pm-AMM slots left for the coordinator; README not pushed yet).
