# Credential security audit — PerpGuard (Dec 8, 2026)

Scope: `pyth-keeper/` (keeper + helpers), `pmamm/` scripts, `repo/`
(program, tests, app). Method: grep for secret/seed/key logging and
hardcoded credentials, file-permission review, key-inventory mapping.
All keys below are **devnet throwaways** ($0 value); the controls are
written so the same layout is safe to carry to mainnet.

These measures **reduce, not eliminate**, credential risk: a compromised
host still exposes hot keys, which is why balances are capped and the
highest-privilege key is kept out of routine keeper paths where the
program design allows it.

## Findings

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | No code logs secret material. Grep across keeper/pmamm/repo found zero `print`/`console.log` of seeds, secret keys, or keypair contents. The keeper logs only truncated public keys. | — | Clean (verified) |
| 2 | `pmamm/lib.cjs` `saveKp`, `pmamm/probe.cjs`, `pmamm/test-custom-mint2.cjs` wrote keypair JSON without restrictive permissions (files landed 0664). | Medium (devnet) | **Fixed**: writers now use `{mode: 0o600}`; existing files `chmod 600` (`pmamm/wallets/*.json`, `pmamm/custom-mint.json`, `pyth-keeper/burner-keypair.json`) |
| 3 | `pmamm/custom-mint.json` stores a raw mock-USDC mint secret array on disk (devnet demo mint authority). | Low (devnet) | **Fixed**: 0600 + gitignored; rotation = regenerate the demo mint (documented below) |
| 4 | `pmamm/airdrop-try.cjs` carried an RPC URL with an `api-key=` parameter (4-char demo value, not a real credential). | Low | **Fixed**: replaced with `YOUR_HELIUS_KEY` placeholder; real keys belong in `.env` |
| 5 | `repo/` had no `.gitignore` and no `.env.example`. No keypair files were present inside `repo/` (verified) — keys live in the workspace root, outside the repo. | Medium | **Fixed**: added `repo/.gitignore` (keypairs, `.env`, wallets, keeper state) + `repo/.env.example` (placeholders only) |
| 6 | Keeper `load_kp` read keypairs silently regardless of file permissions. | Low | **Fixed** in hardened keeper: emits `KEY_PERMS_WARNING` (path basename + mode only, never contents) when a keypair file is group/world-accessible |
| 7 | Browser demo generates a burner keypair held in page memory only (a JS variable — never written to localStorage/sessionStorage; verified in `app/index.html`). Any XSS on the demo origin during the session could still exfiltrate it. | Medium (devnet demo) | Accepted for devnet demo with capped funds (in-memory only, dies with the tab); mainnet roadmap: wallet-adapter signing, no raw secrets in page memory |
| 8 | Deploy/authority key is also the feed authority used for routine `push_price` (program enforces `has_one = authority` on the feed), so the hot keeper path holds a higher-privilege key than strictly needed. | Medium | Documented; mitigation below (separation roadmap). Resolve/claim cranking already uses the low-privilege burner |

## Key inventory & least-privilege map

| Key | Pubkey (devnet) | Held by | Can do | Cannot do |
|---|---|---|---|---|
| Deployer / market+feed authority (`deploy-keypair.json`) | `A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED` | Operator host | Deploy/upgrade program (upgrade authority), `init_feed`, `push_price` (feed authority), `create_market`, `seed_vault`, `set_paused`, attested-mode resolve, bet/claim as a user | Resolve oracle markets early or against the TWAP (no override exists); move vault funds outside program rules |
| Program identity (`program-keypair.json`) | `t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t` | Operator host | Names the program address at deploy time | Anything at runtime (not a signer for instructions) |
| Keeper/burner (`pyth-keeper/burner-keypair.json`) | `J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3` | Keeper host | Permissionless `resolve_market` crank, `liquidate` crank, bet/claim its own bets | Pause markets, push prices, attested resolve, touch others' bets (PDA seeds bind bettor) |
| Demo traders (`pmamm/wallets/*.json`) | various | Demo host | Bet/swap/claim as themselves in pm-AMM demos | Any authority action |
| Mock-USDC mint (`pmamm/custom-mint.json`) | mint `3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR` | Demo host | Mint demo USDC for pm-AMM tests | Anything in PerpGuard program scope |
| Deploy buffers (`buffer*-keypair.json`) | various | Operator host | Hold program bytes during deploy | Anything after deploy completes |

On-chain enforcement backs this map: `set_paused` requires
`has_one = authority`; attested resolve requires
`caller == authority` (error 6018, proven in fault test c1); bet/claim
PDAs seed-bind the bettor (wrong-signer claim rejected, fault test c2);
oracle-mode resolution ignores caller identity entirely.

## Separation & rotation plan (roadmap, honest status)

- **Today (devnet):** authority key doubles as feed pusher because the
  deployed program binds the feed to its creating authority. Routine
  cranking (resolve/liquidate) already runs on the low-privilege
  burner with a capped balance (~0.04 SOL at audit time).
- **Mainnet hardening:** (1) program upgrade authority → multisig;
  (2) dedicated keeper hot wallet as feed authority, separate from the
  market authority, balance-capped with automated top-ups;
  (3) market authority (pause/attested) in cold storage;
  (4) hardware-wallet signing for authority actions.
- **Rotation:** authority pubkeys are baked into feed/market PDAs, so
  rotation means creating a successor feed/markets under the new
  authority and pausing the old markets (`set_paused` keeps claims
  live, so funds are never trapped during migration). Burner/keeper
  keys rotate freely: generate a new keypair, fund it, retire the old
  one — no on-chain migration needed because cranking is
  permissionless. Demo mint rotation = mint a new mock token and
  re-point the demo config.
- **Compromise response:** `set_paused(true)` on affected markets
  (blocks new bets/positions, claims stay live), keeper kill switch
  (`PERPGUARD_HALT=1` / halt file) stops all keeper sends, then rotate
  per above.

## For SECURITY.md (docs team)

Lift verbatim: the key inventory table, the on-chain enforcement
paragraph, and the rotation plan. Keep the framing: guards and key
separation **reduce, not eliminate**, risk.
