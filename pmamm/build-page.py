#!/usr/bin/env python3
"""Build the pm-AMM trading demo page: patch repo/app/index.html in place (backup first)."""
import json, pathlib, subprocess, sys, datetime

ROOT = pathlib.Path.home() / "workspace/hackathons/solana-perpguard"
IDX = ROOT / "repo/app/index.html"
BACKUP = ROOT / "repo/app/index.backup.html"
PM = ROOT / "pmamm"

html = IDX.read_text()
if "pmMarketList" in html:
    print("already patched — rebuilding from backup")
    html = BACKUP.read_text()
else:
    BACKUP.write_text(html)
    print("backup written:", BACKUP)

def rep(old, new, must=True):
    global html
    if old not in html:
        if must: sys.exit("PATCH MISS: " + old[:90])
        print("skip (absent):", old[:60]); return
    html = html.replace(old, new, 1)

# --- fresh snapshot via harness lib ---
node_snap = subprocess.run(["node", "-e", """
const {PublicKey}=require("@solana/web3.js"); const L=require("./lib.cjs"); const H=require("./browser-harness-lib.cjs");
(async()=>{ const infos=await L.conn.getMultipleAccountsInfo(H.OUR.map(a=>new PublicKey(a)));
 const rows=[]; infos.forEach((inf,i)=>{ if(!inf) return; const m=H.decodeMarket(inf.data); const q=H.quote(m);
  rows.push({addr:H.OUR[i],name:m.name,marketId:m.marketId.toString(),endTs:m.endTs,resolved:m.resolved,winningSide:m.winningSide,price:+q.price.toFixed(4),poolUsd:+q.poolUsd.toFixed(2),collateral:m.collateral.toBase58()}); });
 console.log(JSON.stringify({asOf:new Date().toISOString(),markets:rows})); })();
"""], cwd=PM, capture_output=True, text=True, timeout=120)
snap_line = [l for l in node_snap.stdout.splitlines() if l.startswith("{")]
if not snap_line: sys.exit("snapshot failed: " + node_snap.stderr[-400:])
snap = json.loads(snap_line[-1])
print("snapshot markets:", len(snap["markets"]))

metrics = json.loads((PM / "metrics.json").read_text())
gen = datetime.datetime.fromisoformat(metrics["generatedAt"].replace("Z", "+00:00"))
eet = gen + datetime.timedelta(hours=2)
metrics_snap = {"swapsVerified": metrics["swapsVerified"], "swapVolumeUsdc": metrics["swapVolumeUsdc"],
                "daoFeesUsdc": metrics["daoFeesUsdc"], "creatorFeesUsdc": metrics["creatorFeesUsdc"],
                "marketsCreated": metrics["marketsCreated"], "asOf": eet.strftime("Dec 8, 2026 %H:%M EET")}
print("metrics:", metrics_snap)

panel_js = (PM / "panel.js.txt").read_text()
panel_js = panel_js.replace("__PM_SNAP__", json.dumps(snap)).replace("__PM_METRICS__", json.dumps(metrics_snap))

# --- ATTACK BLOCKED rows: guard-demo JSON if present, else Pyth evidence on record ---
attack_rows = ""
def _txlink(sig, label="tx ↗"):
    return f'<a href="https://explorer.solana.com/tx/{sig}?cluster=devnet" target="_blank" rel="noopener">{label}</a>' if sig else ""
def _addrlink(addr, label="account ↗"):
    return f'<a href="https://explorer.solana.com/address/{addr}?cluster=devnet" target="_blank" rel="noopener">{label}</a>' if addr else ""
gev = ROOT / "guard-demo/evidence.json"
if gev.exists():
    try:
        ev = json.loads(gev.read_text()); pr = ev.get("proofs") or {}; mk = ev.get("markets") or {}
        rows = []
        w = pr.get("whale_cap")
        if w:
            ab = w.get("abs_cap_block") or {}; sb = w.get("share_cap_block") or {}; wc = w.get("within_cap_bet") or {}
            rows.append(f'<div class="guard" style="border-color:#92400e">⛔ <b>Whale cap blocked on-chain (live)</b><br><span class="small">Attack: whale bets 0.03 SOL over the 0.02 SOL max bet, then tries to reach 33.3% of the YES side. Guard: program reverted both — <b>InvalidAmount (6011)</b> and <b>PositionCapExceeded (6012)</b>, the 30% side-share cap. Result: a within-cap 0.008 SOL bet (25.9% share) succeeded; the whale never owned the side. On-chain guard — binds every wallet.</span><br>{_txlink(ab.get("sig"),"blocked: over max bet ↗")} · {_txlink(sb.get("sig"),"blocked: 33.3% share ↗")} · {_txlink(wc.get("sig"),"allowed: within cap ↗")} · {_addrlink((mk.get("whale") or {}).get("pda"),"demo market ↗")}</div>')
        st = pr.get("stale_block")
        if st:
            rows.append(f'<div class="guard" style="border-color:#92400e">⛔ <b>Stale/insufficient resolution blocked (live)</b><br><span class="small">Attack: resolve a TWAP market from a feed with only 2 prints. Guard: on-chain resolution reverted — TWAP needs ≥3 prints spanning ≥½ the window. Keeper layer: Pyth BTC/USD was rejected live this run on G6 (stale 177,739s &gt; 180s) while fresh SOL/USD prints passed G1–G7. Result: no settlement on stale data, ever.</span><br>{_txlink(st.get("sig"),"blocked resolve tx ↗")} · {_addrlink((mk.get("stale") or {}).get("pda"),"demo market ↗")}<br><span class="small">Live now: <b id="attackPyth">checking Pyth guards…</b></span></div>')
        sp = pr.get("spike")
        if sp:
            # v2 proof: sigs from DEMO-PANEL-DATA.json (final structured panel data)
            _sigs = {}
            try:
                _pd = json.loads((ROOT / "guard-demo/DEMO-PANEL-DATA.json").read_text())
                for _it in _pd.get("proofs") or []:
                    if _it.get("id") == "spike":
                        for _k, _u in (_it.get("txs") or {}).items():
                            _sigs[_k] = _u.split("/tx/")[1].split("?")[0]
            except Exception:
                pass
            _g8 = sp.get("g8_keeper_layer") or {}
            _dev = _g8.get("deviation_pct"); _dev = f"{_dev:.2f}" if isinstance(_dev,(int,float)) else _dev
            _tw = sp.get("onchain_twap"); _tw = f"{_tw:.2f}" if isinstance(_tw,(int,float)) else _tw
            _lift = sp.get("twap_lift_vs_fair_pct"); _fair = sp.get("fair_price_P")
            _lift = f"{_lift:.1f}" if isinstance(_lift,(int,float)) else _lift
            _fair = f"{_fair:.2f}" if isinstance(_fair,(int,float)) else _fair
            _out = sp.get("outcome_twap") or sp.get("outcome","")
            _cf = sp.get("outcome_single_print_counterfactual","")
            _claim = ((sp.get("honest_bet") or {}).get("claim_delta_lamports_incl_fee") or 0) / 1e9
            _a1 = pr.get("spike_attempt1") or {}
            _a1line = ""
            if _a1:
                _a1tw = _a1.get("onchain_twap"); _a1tw = f"{_a1tw:.2f}" if isinstance(_a1tw,(int,float)) else _a1tw
                _a1line = f'<br><span class="small">First attempt (honesty line): against a tighter 1.15× strike (${_a1.get("strike","")}), TWAP still cut the +40% spike to +15.3% (${_a1tw}) but crossed by $0.20 after early prints aged out of the window — v2 fixed it with denser prints, a 1.20× strike and an immediate crank.</span>'
            rows.append(f'<div class="guard" style="border-color:#92400e">⛔ <b>+40% spike attack blocked — outcome unchanged (live)</b><br><span class="small">Attack: attacker bet YES, then a raw +40% spike print (<b>${sp.get("spike_price","")}</b>) was pushed at close to drag settlement over the ${sp.get("strike","")} strike (1.20× the ${_fair} fair price). Guard layer 1: the keeper\'s G8 spike check rejects this print at ingest — <b>{_dev}% deviation vs a 5% limit</b>. Guard layer 2 (proven here by bypassing the keeper with a raw authority push): on-chain TWAP settled at <b>${_tw}</b>, just +{_lift}% off fair instead of +40%. Outcome: <b>{_out} — unchanged</b>; a single-print oracle would have settled {_cf} at ${sp.get("spike_price","")} and paid the attacker. Result: the attacker\'s YES stake was lost to the NO side; the honest NO bettor claimed {_claim:.3f} SOL.</span><br>{_txlink(_sigs.get("spike_print",""),"spike print tx ↗")} · {_txlink(_sigs.get("resolve",""),"settlement tx ↗")} · {_txlink(_sigs.get("honest_claim",""),"honest claim tx ↗")} · {_addrlink(sp.get("market_pda") or (mk.get("spike_v2") or {}).get("pda"),"demo market ↗")}{_a1line}</div>')
        if rows:
            attack_rows = "\n".join(rows)
            print("guard-demo evidence rows:", len(rows))
    except Exception as e:
        print("guard-demo evidence parse failed:", e)
gd = ROOT / "guard-demo/DEMO-PANEL-DATA.json"
if gd.exists() and not attack_rows:
    try:
        data = json.loads(gd.read_text())
        items = data if isinstance(data, list) else data.get("proofs") or data.get("rows") or data.get("attacks") or []
        for it in items:
            title = it.get("title") or it.get("name") or "Guard proof"
            atk = it.get("attack") or it.get("attempted") or ""
            grd = it.get("guard") or it.get("guard_fired") or ""
            res = it.get("result") or it.get("settlement") or it.get("outcome") or ""
            links = it.get("links") or ([{"label": "tx ↗", "url": it["tx"]}] if it.get("tx") else [])
            lk = " · ".join(f'<a href="{l.get("url","#")}" target="_blank" rel="noopener">{l.get("label","link ↗")}</a>' for l in links if isinstance(l, dict))
            attack_rows += f'<div class="guard" style="border-color:#92400e">⛔ <b>{title}</b><br><span class="small">Attack: {atk}<br>Guard: {grd}<br>Result: {res}</span><br>{lk}</div>'
        print("guard-demo rows:", len(items))
    except Exception as e:
        print("guard-demo parse failed, using pyth rows:", e); attack_rows = ""
if not attack_rows:
    attack_rows = '''
      <div class="guard" style="border-color:#92400e">⛔ <b>Stale oracle print rejected (G6)</b><br><span class="small">Attack: resolve from a stale Pyth BTC/USD print — the devnet BTC feed sat <b>171,862s (~47.7h)</b> stale. Guard: keeper census rejected it on G6 (staleness ≤180s) in every cycle, while fresh SOL/USD prints (age 28s, 3.84 bps confidence) passed G1–G7 and settled markets. Result: no market ever settled on the stale feed.</span><br><a href="https://explorer.solana.com/address/7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE?cluster=devnet" target="_blank" rel="noopener">Pyth SOL/USD feed ↗</a> · <a href="https://explorer.solana.com/tx/6Qzs477azm4KvTqf8eHN61GH7Eqt4fsahkocWzw6fZmKQjpfdvPXtqWPzZZet8YphLvbTvC5urTeEDc7bwaQ6VH?cluster=devnet" target="_blank" rel="noopener">accepted SOL print tx ↗</a><br><span class="small">Live now: <b id="attackPyth">checking Pyth guards…</b></span></div>
      <div class="guard" style="border-color:#92400e">⛔ <b>Last-second spike diluted by TWAP</b><br><span class="small">Attack: push one manipulated $200 print at close against a $142.50 market. Guard: settlement is the time-weighted average of ≥3 prints spanning ≥½ the window — the spike carries ~1s of weight and moves settlement only to <b>$143.70 (~1%)</b> in our invariant tests. Live proof: two Pyth-TWAP markets settled at TWAP $59.9887 (NO vs $60 strike) and $59.7359 (YES), matching independent recomputation from the on-chain prints.</span><br><a href="https://explorer.solana.com/address/6fAP5pWSxTW1ho1vQcbRTuJPj6c9Z7RcbwQL75U2MrpT?cluster=devnet" target="_blank" rel="noopener">Market A (settled NO) ↗</a> · <a href="https://explorer.solana.com/address/A4Y2FfgDST3Vp1dcWXrqjtH2rFzohGPZJsB8HVMS9TaZ?cluster=devnet" target="_blank" rel="noopener">Market B (settled YES) ↗</a></div>
      <div class="guard" style="border-color:#92400e">⛔ <b>Price-impact guard blocked a pool-moving trade</b><br><span class="small">Attack: shove a thin pm-AMM pool with an oversized swap near expiry. Guard: PerpGuard's pre-trade layer computes post-trade price from live reserves and rejects moves over 800 bps — verified live when a $5 trade into a ~$50 pool was rejected at <b>1,088 bps</b> impact before signing. Honest scope: this guard is client-side pre-trade protection (it cannot be bypassed by our own UI, and the on-chain slippage floor still binds execution).</span><br><button class="secondary" id="attackTryBtn">Try it live — load a $500 test trade</button> <span class="small">The guard verdict updates instantly from real pool math.</span></div>
      <div class="guard" style="border-color:#92400e">⛔ <b>Whale cap + cutoff enforced on-chain</b><br><span class="small">Attack: one wallet corners a side, or snipes after close. Guard: PerpGuard program enforces a per-market max bet, a 30% side-pool share cap per wallet, and reverts bets after close time (on-chain Clock) — try exceeding the cap in the trade panel and the transaction reverts.</span><br><a href="https://explorer.solana.com/address/t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t?cluster=devnet" target="_blank" rel="noopener">PerpGuard program ↗</a></div>'''

# --- CSS ---
rep("  .small { font-size:12px; color:#9ca3af; }",
    "  .small { font-size:12px; color:#9ca3af; }\n  button:disabled { opacity:.45; cursor:not-allowed; }\n  .attackgrid { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:10px; }")

# --- tour step 5 ---
rep('<a href="https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet" target="_blank" rel="noopener">pm-AMM program ↗</a></div>',
    '<a href="https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet" target="_blank" rel="noopener">pm-AMM program ↗</a></div>\n      <div class="step"><b class="num">5</b><b>Real pm-AMM + guards (30s)</b><br><span class="small">Trade live on the real PREDICT pm-AMM program — prices, pools and swaps are on-chain. Then watch the PerpGuard guard layer block a pool-moving trade and a stale oracle print.</span><br><a href="#pmamm">↓ pm-AMM trading</a> · <a href="#attack">↓ ATTACK BLOCKED</a></div>')

# --- metrics strip: replace pm-AMM mini grid ---
rep('''    <div class="grid" style="margin-top:10px">
      <div class="stat"><span>pm-AMM program accounts</span><b id="pmAccounts">–</b></div>
      <div class="stat"><span>pm-AMM recent txs (≤1000 window)</span><b id="pmTxs">–</b></div>
      <div class="stat"><span>pm-AMM program</span><b><a href="https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet" target="_blank" rel="noopener">GV1F…N16y ↗</a></b></div>
    </div>''',
    '''    <div class="grid" style="margin-top:10px">
      <div class="stat"><span>pm-AMM markets (ours)</span><b id="pmMktCount">–</b></div>
      <div class="stat"><span>pm-AMM pool value (live)</span><b id="pmPool">–</b></div>
      <div class="stat"><span>pm-AMM resolved</span><b id="pmResolved">–</b></div>
      <div class="stat"><span>pm-AMM swaps (verified)</span><b id="pmSwaps">–</b></div>
      <div class="stat"><span>pm-AMM volume</span><b id="pmVolume">–</b></div>
      <div class="stat"><span>pm-AMM fees DAO+creator</span><b id="pmFees">–</b></div>
    </div>
    <div class="small" id="pmMetricsNote" style="margin-top:6px"></div>
    <div class="small">pm-AMM program: <a href="https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet" target="_blank" rel="noopener"><code>GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y</code> ↗</a> · <span id="pmProgTxs"></span></div>''')
rep('<span class="small" id="metricsStamp"></span>',
    '<span class="small" id="metricsStamp"></span> <span class="pill" id="agoPill">live · updated just now</span>')

# --- ATTACK + pm-AMM sections before PerpGuard markets ---
sections = '''
  <section class="card" id="attack" style="border-color:#92400e">
    <h2>⛔ ATTACK BLOCKED — manipulation attempts vs PerpGuard guards</h2>
    <div class="small" style="margin-bottom:10px">Real attempts, real guard firings, on-chain receipts. On-chain guards (caps, cutoff, TWAP settlement) bind every user; keeper guards (Pyth G1–G7) bind resolution inputs; the pm-AMM impact guard is client-side pre-trade protection with an on-chain slippage floor behind it — each card says which.</div>
    <div class="attackgrid">__ATTACK_ROWS__
    </div>
  </section>

  <section class="card" id="pmamm">
    <h2>Trade on the real pm-AMM <span class="pill" id="pmMode">loading…</span></h2>
    <div class="sub" style="max-width:none">These are live markets on the real <b>PREDICT pm-AMM program</b> (<a href="https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet" target="_blank" rel="noopener">GV1F…N16y ↗</a>) — Paradigm's dynamic pm-AMM with time-decaying liquidity. Prices, pools, swaps and claims below are read from and written to devnet directly from your browser. Our markets settle in <b>PerpGuard test-USDC</b> (the canonical mUSDC faucet hit its daily cap; same program, same instructions — collateral is a per-market parameter). Canonical mUSDC markets from the reference-app ecosystem are listed separately and are faucet-funded.</div>
    <div id="pmMarketList" class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));margin-top:12px"><span class="small">Loading pm-AMM markets from devnet…</span></div>
    <div id="pmTradeBox" style="margin-top:16px">
      <h2 style="font-size:15px">🛡 Guarded pm-AMM trade</h2>
      <div class="q" id="pmSelName" style="font-weight:700;font-size:15px">Select a market above</div>
      <div class="small" id="pmSelMeta"></div>
      <div class="row" style="margin-top:10px">
        <button class="big yes sel" id="pmSideYes">YES</button>
        <button class="big no" id="pmSideNo">NO</button>
        <button class="secondary sel" id="pmModeBuy">Buy</button>
        <button class="secondary" id="pmModeSell">Sell</button>
        <input id="pmAmount" type="number" step="0.5" value="5" style="width:110px">
        <span class="small" id="pmAmtUnit">USDC in</span>
        <button class="secondary" data-pmamt="1">$1</button>
        <button class="secondary" data-pmamt="5">$5</button>
        <button class="secondary" data-pmamt="10">$10</button>
        <button class="secondary" data-pmamt="25">$25</button>
      </div>
      <div class="grid" style="margin-top:10px">
        <div><label>Slippage cap (on-chain floor)</label><select id="pmSlippage"><option value="50">0.5%</option><option value="100" selected>1%</option><option value="200">2%</option><option value="500">5%</option></select></div>
        <div><label>Max-trade guard (per trade)</label><select id="pmMaxTrade"><option value="5">$5</option><option value="10">$10</option><option value="25" selected>$25</option><option value="50">$50</option><option value="0">No cap</option></select></div>
        <div><label>Price-impact cap</label><input value="800 bps (guard default)" readonly></div>
        <div><label>Balances</label><div id="pmBals"><span class="small">Balances appear after connecting a wallet.</span></div></div>
      </div>
      <div id="pmQuoteBox" style="margin-top:10px"><span class="small">Pick “Trade” on any market card.</span></div>
      <div id="pmVerdict" style="margin-top:10px"></div>
      <div class="row" style="margin-top:10px">
        <button class="big" id="pmExecBtn" disabled>Connect a wallet to trade</button>
        <button id="pmClaimBtn" style="display:none">Claim winnings</button>
        <button class="secondary" id="pmBreakBtn">💥 Try to break the guard ($500)</button>
        <button class="secondary" id="pmRefreshBtn">↻ Refresh markets</button>
      </div>
      <div id="pmResult" style="margin-top:10px"></div>
      <div class="guard" style="margin-top:12px">🛡 <b>PerpGuard guard layer (pre-trade, enforced before signing)</b><br>
      <span class="small">Accrue-then-quote (fresh time-decayed reserves) · resolved/expired markets rejected · price band [2%, 98%] · $10 liquidity floor · your max-trade cap · 800 bps price-impact cap from live pool math · simulation-probed slippage floor (never below 50% of estimate) · market badges show liquidity depth and time-to-expiry. Honest scope: guards run in your browser before signing; the pm-AMM program enforces the slippage floor and pool invariant on-chain.</span></div>
    </div>
    <div style="margin-top:16px">
      <h2 style="font-size:15px">Get test funds</h2>
      <div class="row">
        <button class="secondary" id="pmFaucetBtn">Get 1,000 canonical mUSDC (faucet)</button>
        <button class="secondary" id="pmCopyAddrBtn">Copy my wallet address</button>
        <span class="small" id="pmFaucetMsg"></span>
      </div>
      <div class="small" style="margin-top:6px">Devnet SOL for fees: use the airdrop button in Setup below or <a href="https://faucet.solana.com/" target="_blank" rel="noopener">faucet.solana.com ↗</a>. <b>PerpGuard test-USDC</b> (<a href="https://explorer.solana.com/address/3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR?cluster=devnet" target="_blank" rel="noopener">3swK…cbXR ↗</a>) is minted server-side by the team faucet server (1,000 test-USDC + 0.02 SOL drip per wallet) — the mint key never ships in a web page, and this static demo can't host that server. So: <b>(1)</b> burner + Phantom wallets get live prices, quotes and full guard checks instantly; <b>(2)</b> the canonical mUSDC faucet button above is the self-serve funding path for canonical markets whenever its daily cap lifts; <b>(3)</b> any wallet holding test-USDC trades our 13 open markets directly here — judges can also open each market in the reference app (link on every card). Reference app: <a href="https://pm-amm-devnet.vercel.app" target="_blank" rel="noopener">pm-amm-devnet.vercel.app ↗</a>.</div>
      <h2 style="font-size:15px;margin-top:14px">Canonical mUSDC markets (reference-app ecosystem, top pools)</h2>
      <div id="pmCanonList" class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))"><span class="small">Loading…</span></div>
    </div>
  </section>
'''
rep('  <section class="card" id="markets">', sections.replace("__ATTACK_ROWS__", attack_rows) + '\n  <section class="card" id="markets">')
rep("<h2>Live markets</h2>", "<h2>Live markets — PerpGuard program (TWAP-guarded)</h2>")

# --- JS patches ---
rep('import { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, Keypair }',
    'import { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, Keypair, ComputeBudgetProgram }')
rep('''async function loadPmAmm() {
  try {
    const c = conn();
    const accts = await c.getProgramAccounts(new PublicKey(PMAMM_PROGRAM), { dataSlice: { offset: 0, length: 0 } });
    $("pmAccounts").textContent = accts.length.toLocaleString();
    const sigs = await c.getSignaturesForAddress(new PublicKey(PMAMM_PROGRAM), { limit: 1000 });
    $("pmTxs").textContent = sigs.length.toLocaleString() + (sigs.length >= 1000 ? "+" : "");
  } catch (e) { $("pmAccounts").textContent = "RPC busy"; log("pm-AMM metrics error: " + e.message); }
}''',
    '''async function loadPmAmm() {
  try {
    const sigs = await conn().getSignaturesForAddress(new PublicKey(PMAMM_PROGRAM), { limit: 1000 });
    $("pmProgTxs").textContent = sigs.length.toLocaleString() + (sigs.length >= 1000 ? "+" : "") + " recent program txs";
  } catch (e) { $("pmProgTxs").textContent = "program tx count unavailable (RPC busy)"; }
}''')
rep('''async function refreshBalance() {
  if (!wallet) return;
  try { $("walletBal").value = ((await conn().getBalance(wallet.publicKey)) / LAMPORTS).toFixed(3) + " SOL"; } catch (e) {}
}''',
    '''async function refreshBalance() {
  if (!wallet) return;
  try { $("walletBal").value = ((await conn().getBalance(wallet.publicKey)) / LAMPORTS).toFixed(3) + " SOL"; } catch (e) {}
  if (typeof pmRefreshBalances === "function") pmRefreshBalances();
}''')
rep('$("refreshAllBtn").onclick = () => { loadAll(); loadPmAmm(); loadActivity(); };',
    '$("refreshAllBtn").onclick = () => { loadAll(); loadPmAmm(); loadActivity(); loadPmMarkets(); };')
rep('''async function showPythNow() {
  try {
    const p = await fetchPythSol();
    $("pythNow").textContent = "$" + p.price.toFixed(2) + " · " + p.age + "s · " + p.confBps.toFixed(1) + "bps ✓G1-G7";
  } catch (e) { $("pythNow").textContent = "guard: " + e.message; }
}''',
    '''async function showPythNow() {
  try {
    const p = await fetchPythSol();
    $("pythNow").textContent = "$" + p.price.toFixed(2) + " · " + p.age + "s · " + p.confBps.toFixed(1) + "bps ✓G1-G7";
    const ap = $("attackPyth"); if (ap) ap.textContent = "SOL/USD $" + p.price.toFixed(2) + " accepted (age " + p.age + "s, " + p.confBps.toFixed(1) + " bps, G1–G7 ✓)";
  } catch (e) { $("pythNow").textContent = "guard: " + e.message; const ap = $("attackPyth"); if (ap) ap.textContent = "guard rejected current print: " + e.message; }
}''')
# insert panel JS + attack button wiring before countdown interval
rep('setInterval(() => {\n  document.querySelectorAll("[data-close]")',
    panel_js + '\nconst attackTryBtn = $("attackTryBtn"); if (attackTryBtn) attackTryBtn.onclick = () => { $("pmBreakBtn").click(); };\nlet lastLiveTs = Date.now();\nsetInterval(() => {\n  document.querySelectorAll("[data-close]")')
rep('''  if (marketCache) $("countdown").textContent = fmtCountdown(marketCache.closeTime);
}, 1000);
setInterval(loadAll, 30000);
loadAll(); loadPmAmm(); loadActivity(); showPythNow();''',
    '''  if (marketCache) $("countdown").textContent = fmtCountdown(marketCache.closeTime);
  const ago = Math.floor((Date.now() - lastLiveTs) / 1000);
  const ap2 = $("agoPill"); if (ap2) ap2.textContent = (pmLive ? "live" : "snapshot") + " · updated " + (ago < 2 ? "just now" : ago + "s ago");
}, 1000);
async function refreshTick() { await loadAll(); await loadPmMarkets(); loadPmAmm(); lastLiveTs = Date.now(); }
setInterval(refreshTick, 30000);
loadAll(); loadPmAmm(); showPythNow(); loadPmMarkets(); setTimeout(loadActivity, 4000);''')
rep('log("PerpGuard ready. Judges: 1) live metrics 2) ⚡ Try instantly (burner) or connect wallet 3) resolution proof 4) verify on Explorer.");',
    'log("PerpGuard ready. Judges: 1) live metrics 2) ⚡ Try instantly (burner) or connect wallet 3) trade the real pm-AMM 4) ATTACK BLOCKED guards 5) verify on Explorer.");')

# --- QA gate patches (Dec 8 evening; keep on every rebuild) ---
rep("""    let sim = await pmSim(buildTx(1));
    if (sim.value.err) {
      const winRaw = m.winningSide === 1 ? (pmBals ? pmBals.yesRaw : 0n) : (pmBals ? pmBals.noRaw : 0n);
      sim = await pmSim(buildTx(winRaw > 0n ? winRaw : 1));
      if (sim.value.err) throw new Error("claim simulation failed: " + JSON.stringify(sim.value.err));
      var amtUsed = winRaw > 0n ? winRaw : 1;
    } else var amtUsed = 1;""",
"""    // Claim the FULL winning-token balance (fresh read — never a probe amount).
    const winMint = m.winningSide === 1 ? m.yesMint : m.noMint;
    const winBal = await pmTokenBal(winMint, wallet.publicKey);
    if (!(winBal.raw > 0n)) throw new Error("no winning tokens to claim on this market");
    const sim = await pmSim(buildTx(winBal.raw));
    if (sim.value.err) throw new Error("claim simulation failed: " + JSON.stringify(sim.value.err));
    var amtUsed = winBal.raw;""", must=False)
rep('const TEAM_WALLETS = new Set(["A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED", "7YV15J4YT1RvkQwQrypvKb1wcw2LwTKvGzGhw67xJ3rZ", "DdQ26t1Q94rP55oj5wFYx86oP1sUwSYAghYPGCsM56as"]);',
'const TEAM_WALLETS = new Set(["A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED", "7YV15J4YT1RvkQwQrypvKb1wcw2LwTKvGzGhw67xJ3rZ", "DdQ26t1Q94rP55oj5wFYx86oP1sUwSYAghYPGCsM56as", "J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3", "4yY8LQPLbdSEpdwDQY5ktMBaPU7YVo9A6VbGfcShpVr6", "HPkVcGbvusiwW9YnMBSvyuxtgPuUNdSgJDyTLzn2YH9p", "BdcVmuVtsSAbYHEczYbLo9ERLtmRFZfkgSD3J7daL6xS", "CXLJPFjGcMexzowbeaVsPBdLJCFSryxHbcf9UusCRuw8", "GdLSnHm3RoSrAyqpiMjXX6VQeHek9D9De9Gy6UQpu12P", "7c3pswdv8WUk8966qxj2dASDDoxb9CNxfyppRYsoccxX", "GXJWobmN6k5GxfEH2qy5d5votaBJUBToiZmgNHXiwx6P", "GcnDH8DE6BbFXu2Q5aXmiPbvAsst77kBPYZumQbUbUgn", "4Vieoi4Yb9t1oyyKSAaGcCGHCSzYVFWe3HwRziAXDU6D", "D41U2XsdHe8pYDyqGVhamF9YQP6dGFwQkgKEFQz3BpS2", "9HhE1bUvgKfkFyDj95AFP9Q4MARPu71oCwb8U2K1iNeF", "7qSGJ8KfnPr48cAtAg24DCfEBaE7qe2MJ1LF5QrfuGPh", "9qbgKmiuNva5cLPGmehsSSCsxZRfdteyLrojo5mTTmmj"]);', must=False)
rep("const open = allMarkets.find(m => m.state === 0 && m.kind === 0);",
"const open = allMarkets.find(m => m.state === 0 && m.kind === 0 && Number(m.closeTime) > Math.floor(Date.now() / 1000) + 90);", must=False)
rep("volume += Number(m.yes) + Number(m.no) + Number(m.notional);", "volume += Number(m.yes) + Number(m.no);", must=False)
rep("while fresh SOL/USD prints (age 28s, 3.84 bps confidence) passed G1–G7 and settled markets.",
"while fresh SOL/USD prints (age ≤28s, ~3.8 bps confidence) passed G1–G7 and settled markets.", must=False)
rep("Live proof: two Pyth-TWAP markets settled at TWAP $59.9887 (NO vs $60 strike) and $59.7359 (YES), matching independent recomputation from the on-chain prints.",
"Live proof: two Pyth-TWAP markets settled at TWAP $59.9887 (NO vs $60 strike) and $59.7359 (YES) — settled TWAPs read from the market accounts, outcomes matching the keeper's independent recomputation from the same prints.", must=False)

rep("""async function send(tx, label) {
  tx.feePayer = wallet.publicKey;
  tx.recentBlockhash = (await conn().getLatestBlockhash()).blockhash;
  const signed = await wallet.signTransaction(tx);
  const sig = await conn().sendRawTransaction(signed.serialize());
  log(label + " sent: " + sig);
  await conn().confirmTransaction(sig, "confirmed");
  log(label + " confirmed " + TXLINK(sig));
  return sig;
}""",
"""async function send(tx, label) {
  try {
    tx.feePayer = wallet.publicKey;
    tx.recentBlockhash = (await conn().getLatestBlockhash()).blockhash;
    const signed = await wallet.signTransaction(tx);
    const sig = await conn().sendRawTransaction(signed.serialize());
    log(label + " sent: " + sig);
    const conf = await conn().confirmTransaction(sig, "confirmed");
    if (conf.value && conf.value.err) { log(label + " FAILED on-chain: " + JSON.stringify(conf.value.err) + " — see " + TXLINK(sig)); return null; }
    log(label + " confirmed " + TXLINK(sig));
    return sig;
  } catch (e) { log(label + " failed: " + e.message); return null; }
}""", must=False)
rep(": (m.paused ? '<span class=\"pill amber\">Paused</span>' : '<span class=\"pill green\">Open</span>');",
": (m.paused ? '<span class=\"pill amber\">Paused</span>' : (Number(m.closeTime) <= Math.floor(Date.now() / 1000) ? '<span class=\"pill amber\">Closed — awaiting resolution</span>' : '<span class=\"pill green\">Open</span>'));", must=False)
rep(": '<span class=\"pill green\">Open</span>';",
": (q.secsLeft > 0 ? '<span class=\"pill green\">Open</span>' : '<span class=\"pill amber\">Ended — awaiting resolution</span>');", must=False)

IDX.write_text(html)
print("page built:", len(html), "bytes")
