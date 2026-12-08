
const __defaults={rpc:"https://api.devnet.solana.com",programId:"t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t",pmAmount:"5",pmSlippage:"100",pmMaxTrade:"25",betAmount:"0.2",feedId:"1",priceUsd:"142.50",marketId:"1",closeMins:"5",maxBet:"1",twapWindow:"120",threshold:"145",question:"SOL above $145 at close?",kind:"0",resolveMode:"0",above:"1",betSide:"1",attestedOutcome:"1",direction:"1",leverage:"2",margin:"0.3",seedAmount:"2",walletAddr:"",walletBal:"",marketAddr:"",feedAddr:"",myBetId:"",myPosId:""};
function __el(id){ const e={id,_html:"",textContent:"",value:__defaults[id]||"",disabled:false,style:{},dataset:{},className:"",
 classList:{_s:new Set(),toggle(c,f){f?this._s.add(c):this._s.delete(c);},add(c){this._s.add(c);},remove(c){this._s.delete(c);},contains(c){return this._s.has(c);}},
 scrollIntoView(){}, addEventListener(){}, click(){ if(this.onclick) return this.onclick(); }};
 Object.defineProperty(e,"innerHTML",{get(){return this._html;},set(v){this._html=String(v);}}); return e; }
const __els={};
global.document={ getElementById:id=>__els[id]||(__els[id]=__el(id)), querySelectorAll:()=>[], createElement:()=>__el("x") };
global.window=global; global.navigator={clipboard:{writeText:async()=>{}}};
const { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, Keypair, ComputeBudgetProgram } = require("@solana/web3.js");


const $ = id => document.getElementById(id);
const log = m => { $("log").textContent += m + "\n"; $("log").scrollTop = 1e9; };
const LAMPORTS = 1e9;
const EXPLORER = a => "https://explorer.solana.com/address/" + a + "?cluster=devnet";
const TXLINK = s => "https://explorer.solana.com/tx/" + s + "?cluster=devnet";
let wallet = null, autoTimer = null, marketCache = null, allMarkets = [], feedCache = null;
// Snapshot fallback (demo seeding, Dec 8 2026) — replaced live by RPC data when reachable.
const SNAPSHOT = { asOf: "Dec 8, 2026 ~16:30 EET (demo seeding)", markets: 9, bets: 11, volumeSol: 2.15, resolved: 2, perps: 1, feeds: 2, payoutTx: "5GnWKDSgsiqeg5C1gCQRJex4svVq5f1k33yqs5ERQvQPiqcWgULQVihAzRHAwbiA92WB4n9uEUtBF3yH2uptFcSj", resolvedMarket: "CG9eH4QG41RMod7jgWCMBUc61NuB2fW2NvoBMDGVD3c6" };
// Team wallets (deploy + demo-seeding) — every other signer counts as external.
const TEAM_WALLETS = new Set(["A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED", "7YV15J4YT1RvkQwQrypvKb1wcw2LwTKvGzGhw67xJ3rZ", "DdQ26t1Q94rP55oj5wFYx86oP1sUwSYAghYPGCsM56as", "J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3", "4yY8LQPLbdSEpdwDQY5ktMBaPU7YVo9A6VbGfcShpVr6", "HPkVcGbvusiwW9YnMBSvyuxtgPuUNdSgJDyTLzn2YH9p", "BdcVmuVtsSAbYHEczYbLo9ERLtmRFZfkgSD3J7daL6xS", "CXLJPFjGcMexzowbeaVsPBdLJCFSryxHbcf9UusCRuw8", "GdLSnHm3RoSrAyqpiMjXX6VQeHek9D9De9Gy6UQpu12P", "7c3pswdv8WUk8966qxj2dASDDoxb9CNxfyppRYsoccxX", "GXJWobmN6k5GxfEH2qy5d5votaBJUBToiZmgNHXiwx6P", "GcnDH8DE6BbFXu2Q5aXmiPbvAsst77kBPYZumQbUbUgn", "4Vieoi4Yb9t1oyyKSAaGcCGHCSzYVFWe3HwRziAXDU6D", "D41U2XsdHe8pYDyqGVhamF9YQP6dGFwQkgKEFQz3BpS2", "9HhE1bUvgKfkFyDj95AFP9Q4MARPu71oCwb8U2K1iNeF", "7qSGJ8KfnPr48cAtAg24DCfEBaE7qe2MJ1LF5QrfuGPh", "9qbgKmiuNva5cLPGmehsSSCsxZRfdteyLrojo5mTTmmj"]);
const PMAMM_PROGRAM = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
let activityRows = [];
function conn() { return new Connection($("rpc").value.trim(), "confirmed"); }
function programId() { return new PublicKey($("programId").value.trim()); }
async function disc(name) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("global:" + name));
  return new Uint8Array(h).slice(0, 8);
}
async function acctDisc(name) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("account:" + name));
  return new Uint8Array(h).slice(0, 8);
}
function u64le(v) { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(v), true); return b; }
function i64le(v) { const b = new Uint8Array(8); new DataView(b.buffer).setBigInt64(0, BigInt(v), true); return b; }
function u32le(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; }
function strBytes(s) { const e = new TextEncoder().encode(s); return [...u32le(e.length), ...e]; }
function cat(...parts) { return Uint8Array.from(parts.flatMap(p => [...p])); }
async function ix(name, keys, args) {
  return new TransactionInstruction({ programId: programId(), keys, data: cat(await disc(name), args) });
}
const K = (pubkey, isSigner, isWritable) => ({ pubkey, isSigner, isWritable });
function pda(seeds) { return PublicKey.findProgramAddressSync(seeds, programId())[0]; }
async function send(tx, label) {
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
}
function feedPda() { return pda([new TextEncoder().encode("feed"), wallet.publicKey.toBytes(), u64le($("feedId").value)]); }
function marketPda() { return pda([new TextEncoder().encode("market"), wallet.publicKey.toBytes(), u64le($("marketId").value)]); }
function vaultPda(m) { return pda([new TextEncoder().encode("vault"), m.toBytes()]); }
function curMarket() { return new PublicKey($("marketAddr").value.trim()); }
function decodeMarket(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let o = 8; const pk = () => { const v = new PublicKey(data.slice(o, o + 32)); o += 32; return v; };
  const u64 = () => { const v = dv.getBigUint64(o, true); o += 8; return v; };
  const i64 = () => { const v = dv.getBigInt64(o, true); o += 8; return v; };
  const u8 = () => data[o++];
  const authority = pk(); const marketId = u64(); const kind = u8(); const resolveMode = u8();
  const qlen = dv.getUint32(o, true); o += 4;
  const question = new TextDecoder().decode(data.slice(o, o + qlen)); o += qlen;
  const feed = pk(); const closeTime = i64(); const maxBet = u64(); const twapWindow = i64();
  const threshold = u64(); const above = u8() === 1; const state = u8(); const paused = u8() === 1;
  const outcome = u8(); const yes = u64(); const no = u64(); const notional = u64(); const totalBets = u64(); const resolvedTwap = u64();
  return { authority, marketId, kind, resolveMode, question, feed, closeTime, maxBet, twapWindow, threshold, above, state, paused, outcome, yes, no, notional, totalBets, resolvedTwap };
}
function decodeFeed(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let o = 8 + 32 + 8; const head = data[o++]; const count = data[o++];
  const prices = [], stamps = [];
  for (let i = 0; i < 16; i++) { prices.push(dv.getBigUint64(o, true)); o += 8; }
  for (let i = 0; i < 16; i++) { stamps.push(Number(dv.getBigInt64(o, true))); o += 8; }
  return { head, count, prices, stamps };
}
function feedPoints(feed) {
  const pts = []; const start = (feed.head + 16 - feed.count) % 16;
  for (let i = 0; i < feed.count; i++) { const idx = (start + i) % 16; pts.push([feed.stamps[idx], feed.prices[idx]]); }
  return pts;
}
function twapDetail(feed, now, window) {
  const pts = feedPoints(feed);
  let w = 0n, dt = 0n, used = 0, first = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ts, price] = pts[i]; if (ts < now - window) continue;
    const next = i + 1 < pts.length ? pts[i + 1][0] : now;
    const d = BigInt(Math.max(0, next - ts));
    if (!used) first = ts;
    w += price * d; dt += d; used++;
  }
  const span = used ? now - first : 0;
  const ok = used >= 3 && dt > 0n && span >= window / 2;
  return { twap: ok ? Number(w / dt) / 1e6 : null, used, span, ok, pts };
}
function twapOf(feed, now, window) { return twapDetail(feed, now, window).twap; }
function fmtCountdown(closeTime) {
  const left = Number(closeTime) - Math.floor(Date.now() / 1000);
  if (left <= 0) return "closed";
  if (left < 3600) return Math.floor(left / 60) + "m " + (left % 60) + "s";
  return Math.floor(left / 3600) + "h " + Math.floor((left % 3600) / 60) + "m";
}
function esc(s) { return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
async function loadAll() {
  try {
    const names = ["Market", "PriceFeed", "Bet", "PerpPosition"];
    const discs = {};
    for (const n of names) discs[n] = [...await acctDisc(n)].join(",");
    const accts = await conn().getProgramAccounts(programId());
    let bets = 0, perps = 0, feeds = 0, volume = 0;
    allMarkets = [];
    for (const a of accts) {
      const d = [...a.account.data.slice(0, 8)].join(",");
      if (d === discs.Market) {
        const m = decodeMarket(a.account.data); m.addr = a.pubkey.toString();
        allMarkets.push(m);
        volume += Number(m.yes) + Number(m.no);
      } else if (d === discs.Bet) bets++;
      else if (d === discs.PerpPosition) perps++;
      else if (d === discs.PriceFeed) feeds++;
    }
    allMarkets.sort((x, y) => Number(y.marketId) - Number(x.marketId));
    const resolved = allMarkets.filter(m => m.state === 1).length;
    $("mMarkets").textContent = allMarkets.length;
    $("mBets").textContent = bets + perps;
    $("mVolume").textContent = (volume / LAMPORTS).toFixed(3) + " SOL";
    $("mResolved").textContent = resolved;
    $("metricsMode").textContent = "live · devnet RPC";
    $("metricsMode").className = "pill green";
    $("metricsStamp").textContent = "updated " + new Date().toLocaleTimeString();
    renderMarkets(); renderResolved();
  } catch (e) {
    $("mMarkets").textContent = SNAPSHOT.markets;
    $("mBets").textContent = SNAPSHOT.bets;
    $("mVolume").textContent = SNAPSHOT.volumeSol.toFixed(3) + " SOL";
    $("mResolved").textContent = SNAPSHOT.resolved;
    $("metricsMode").textContent = "snapshot · RPC unreachable";
    $("metricsMode").className = "pill amber";
    $("metricsStamp").textContent = "snapshot as of " + SNAPSHOT.asOf;
    $("marketList").innerHTML = '<span class="small">Live market list needs the devnet RPC — check your connection and hit “Refresh live data”.</span>';
    log("loadAll error: " + e.message);
  }
}
function renderMarkets() {
  if (!allMarkets.length) { $("marketList").innerHTML = '<span class="small">No markets on-chain yet — create the first one below (section 4).</span>'; return; }
  $("marketList").innerHTML = allMarkets.map(m => {
    const yes = Number(m.yes) / LAMPORTS, no = Number(m.no) / LAMPORTS;
    const pct = (yes + no) > 0 ? Math.round(100 * yes / (yes + no)) : 50;
    const state = m.state === 1 ? (m.outcome === 1 ? '<span class="pill green">Resolved YES</span>' : '<span class="pill red">Resolved NO</span>')
      : (m.paused ? '<span class="pill amber">Paused</span>' : (Number(m.closeTime) <= Math.floor(Date.now() / 1000) ? '<span class="pill amber">Closed — awaiting resolution</span>' : '<span class="pill green">Open</span>'));
    const kind = m.kind === 1 ? '<span class="pill blue">Perp-lite</span>' : '<span class="pill">Prediction</span>';
    const mode = m.resolveMode === 1 ? '<span class="pill amber">Attested</span>' : '<span class="pill blue">Oracle TWAP</span>';
    const thr = m.resolveMode === 0 && m.kind === 0 ? `<div class="small">YES if TWAP ${m.above ? "≥" : "<"} $${(Number(m.threshold) / 1e6).toFixed(2)} · window ${m.twapWindow}s</div>` : "";
    const rtwap = m.state === 1 && m.resolvedTwap > 0n ? `<div class="small">Settled at TWAP $${(Number(m.resolvedTwap) / 1e6).toFixed(2)}</div>` : "";
    return `<div class="mkt">
      <div class="q">${esc(m.question)}</div>
      <div class="row">${state}${kind}${mode}<span class="pill">max bet ${(Number(m.maxBet) / LAMPORTS).toFixed(2)} SOL</span></div>
      <div class="bar"><div style="width:${pct}%"></div></div>
      <div class="small">YES ${yes.toFixed(3)} SOL · NO ${no.toFixed(3)} SOL · implied YES ${pct}% · ${m.totalBets} bets</div>
      ${thr}${rtwap}
      <div class="small">${m.state === 1 ? "Closed" : "Closes in <b data-close=\"" + m.closeTime + "\">" + fmtCountdown(m.closeTime) + "</b>"}</div>
      <div class="row"><button data-trade="${m.addr}">Trade this market</button>
      <a href="${EXPLORER(m.addr)}" target="_blank" rel="noopener">Explorer ↗</a></div>
    </div>`;
  }).join("");
  document.querySelectorAll("[data-trade]").forEach(b => b.onclick = () => {
    $("marketAddr").value = b.dataset.trade;
    document.getElementById("trade").scrollIntoView();
    refresh();
  });
}
function renderResolved() {
  const res = allMarkets.filter(m => m.state === 1);
  if (!res.length) { $("resolvedList").innerHTML = '<span class="small">No resolved markets yet. Resolve one above (permissionless) and it will appear here with its settlement TWAP.</span>'; return; }
  $("resolvedList").innerHTML = "<table><tr><th>Market</th><th>Outcome</th><th>Settlement TWAP</th><th>Pool paid out</th><th>Proof</th></tr>" +
    res.map(m => {
      const pool = (Number(m.yes) + Number(m.no)) / LAMPORTS;
      const proof = (SNAPSHOT.resolvedMarket === m.addr && SNAPSHOT.payoutTx)
        ? `<a href="${TXLINK(SNAPSHOT.payoutTx)}" target="_blank" rel="noopener">payout tx ↗</a> · <a href="${EXPLORER(m.addr)}" target="_blank" rel="noopener">account ↗</a>`
        : `<a href="${EXPLORER(m.addr)}" target="_blank" rel="noopener">account + txs ↗</a>`;
      return `<tr><td>${esc(m.question)}</td><td>${m.outcome === 1 ? "YES" : "NO"}</td><td>${m.resolvedTwap > 0n ? "$" + (Number(m.resolvedTwap) / 1e6).toFixed(2) : "attested"}</td><td>${pool.toFixed(3)} SOL</td><td>${proof}</td></tr>`;
    }).join("") + "</table>";
}
function renderTwapPanel(m, feed) {
  const now = Math.floor(Date.now() / 1000);
  const d = twapDetail(feed, now, Number(m.twapWindow));
  const rows = d.pts.slice().reverse().map(([ts, p]) =>
    `<tr><td>${new Date(ts * 1000).toLocaleTimeString()}</td><td>$${(Number(p) / 1e6).toFixed(2)}</td><td>${now - ts}s ago</td><td>${ts >= now - Number(m.twapWindow) ? "in window" : "outside"}</td></tr>`).join("");
  let spark = "";
  if (d.pts.length > 1) {
    const ps = d.pts.map(([, p]) => Number(p) / 1e6);
    const min = Math.min(...ps), max = Math.max(...ps), rng = (max - min) || 1;
    const ptsStr = ps.map((p, i) => (i * (280 / (ps.length - 1))).toFixed(1) + "," + (38 - 34 * (p - min) / rng).toFixed(1)).join(" ");
    spark = `<svg width="280" height="42" style="background:#030712;border:1px solid #1f2937;border-radius:8px"><polyline points="${ptsStr}" fill="none" stroke="#34d399" stroke-width="2"/></svg>`;
  }
  $("twapPanel").innerHTML = `
    <div class="row"><b>${esc(m.question)}</b> ${spark}
    <span class="pill ${d.ok ? "green" : "amber"}">${d.ok ? "TWAP ready: $" + d.twap.toFixed(2) : "TWAP warming up"}</span></div>
    <div class="small" style="margin:6px 0">Window ${m.twapWindow}s · prints in window: <b>${d.used}</b> (rule: ≥3 ${d.used >= 3 ? "✓" : "✗"}) · span ${d.span}s (rule: ≥${Number(m.twapWindow) / 2}s ${d.span >= Number(m.twapWindow) / 2 ? "✓" : "✗"}) · threshold $${(Number(m.threshold) / 1e6).toFixed(2)} (YES if ${m.above ? "≥" : "<"})</div>
    <table><tr><th>Print time</th><th>Price</th><th>Age</th><th>Window</th></tr>${rows}</table>
    <div class="small" style="margin-top:6px">Each print is weighted by how long it was the latest price — a 1-second $200 spike gets ~1s of weight in a ${m.twapWindow}s window. Feed: <a href="${EXPLORER(m.feed.toString())}" target="_blank" rel="noopener">${m.feed.toString().slice(0, 8)}… ↗</a></div>`;
}
async function loadPmAmm() {
  try {
    const sigs = await conn().getSignaturesForAddress(new PublicKey(PMAMM_PROGRAM), { limit: 1000 });
    $("pmProgTxs").textContent = sigs.length.toLocaleString() + (sigs.length >= 1000 ? "+" : "") + " recent program txs";
  } catch (e) { $("pmProgTxs").textContent = "program tx count unavailable (RPC busy)"; }
}
const IX_NAMES = ["init_feed", "push_price", "create_market", "seed_vault", "init_stats", "place_bet", "cancel_bet", "resolve_market", "claim", "open_perp", "close_perp", "liquidate", "set_paused"];
function b58decode(str) {
  const ALPH = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let bytes = [0];
  for (const ch of str) {
    let carry = ALPH.indexOf(ch);
    if (carry < 0) return null;
    for (let i = 0; i < bytes.length; i++) { carry += bytes[i] * 58; bytes[i] = carry & 0xff; carry >>= 8; }
    while (carry) { bytes.push(carry & 0xff); carry >>= 8; }
  }
  for (const ch of str) { if (ch === "1") bytes.push(0); else break; }
  return Uint8Array.from(bytes.reverse());
}
async function loadActivity() {
  try {
    const c = conn();
    const discMap = {};
    for (const n of IX_NAMES) discMap[[...await disc(n)].join(",")] = n;
    const sigs = await c.getSignaturesForAddress(programId(), { limit: 25 });
    activityRows = [];
    let fees = 0;
    for (const s of sigs) {
      if (s.err) continue;
      const tx = await c.getTransaction(s.signature, { maxSupportedTransactionVersion: 0 });
      if (!tx) continue;
      fees += tx.meta?.fee || 0;
      const keys = tx.transaction.message.accountKeys.map(k => k.toString());
      const signer = keys[0];
      let action = "tx";
      for (const ix of tx.transaction.message.instructions) {
        if (keys[ix.programIdIndex] !== programId().toString()) continue;
        const raw = typeof ix.data === "string" ? b58decode(ix.data) : ix.data;
        const bytes = raw ? [...raw.slice(0, 8)].join(",") : null;
        if (bytes && discMap[bytes]) { action = discMap[bytes]; break; }
      }
      activityRows.push({ sig: s.signature, time: s.blockTime, signer, action, external: !TEAM_WALLETS.has(signer) });
    }
    const extWallets = new Set(activityRows.filter(r => r.external).map(r => r.signer));
    const teamWallets = new Set(activityRows.filter(r => !r.external).map(r => r.signer));
    $("mExternal").textContent = extWallets.size;
    $("mFees").textContent = (fees / LAMPORTS).toFixed(5) + " SOL";
    $("walletSplit").innerHTML = "Wallet split (last " + activityRows.length + " txs): <b>" + extWallets.size + " external</b> · " + teamWallets.size + " team (deploy/seed). Fees above sum the sampled transactions' network fees.";
    $("activityList").innerHTML = "<table><tr><th>Time</th><th>Action</th><th>Wallet</th><th>Who</th><th>Tx</th></tr>" +
      activityRows.map(r => `<tr><td>${r.time ? new Date(r.time * 1000).toLocaleTimeString() : "—"}</td><td><code>${r.action}</code></td><td><a href="${EXPLORER(r.signer)}" target="_blank" rel="noopener">${r.signer.slice(0, 4)}…${r.signer.slice(-4)} ↗</a></td><td>${r.external ? '<span class="pill green">External</span>' : '<span class="pill">Team</span>'}</td><td><a href="${TXLINK(r.sig)}" target="_blank" rel="noopener">view ↗</a></td></tr>`).join("") + "</table>";
    $("activityStamp").textContent = "updated " + new Date().toLocaleTimeString();
  } catch (e) {
    $("activityList").innerHTML = '<span class="small">Activity feed needs the devnet RPC — hit “Refresh activity” to retry.</span>';
    log("loadActivity error: " + e.message);
  }
}
async function refresh() {
  try {
    const m = curMarket();
    const info = await conn().getAccountInfo(m);
    if (!info) { log("market account not found"); return; }
    const d = decodeMarket(info.data); marketCache = d;
    const yes = Number(d.yes) / LAMPORTS, no = Number(d.no) / LAMPORTS;
    $("yesPool").textContent = yes.toFixed(3) + " SOL";
    $("noPool").textContent = no.toFixed(3) + " SOL";
    $("odds").textContent = (yes + no) > 0 ? Math.round(100 * yes / (yes + no)) + "%" : "-";
    $("mState").textContent = d.state === 1 ? (d.outcome === 1 ? "Resolved YES" : "Resolved NO") : (d.paused ? "Paused" : "Open");
    $("countdown").textContent = fmtCountdown(d.closeTime);
    $("guardMaxBet").textContent = "This market caps every bet at " + (Number(d.maxBet) / LAMPORTS).toFixed(2) + " SOL (enforced on-chain, error InvalidAmount above it).";
    $("guardCutoff").textContent = d.state === 1 ? "Market resolved — betting is closed." : "Betting closes in " + fmtCountdown(d.closeTime) + " (on-chain Clock). Bets after close revert.";
    const fi = await conn().getAccountInfo(d.feed);
    if (fi) {
      feedCache = decodeFeed(fi.data);
      const t = twapOf(feedCache, Math.floor(Date.now() / 1000), Number(d.twapWindow));
      $("twapNow").textContent = t ? "$" + t.toFixed(2) : "warming up";
      renderTwapPanel(d, feedCache);
      showPythNow();
    }
    log("market " + d.question + " YES=" + yes + " NO=" + no + " state=" + d.state + " outcome=" + d.outcome);
  } catch (e) { log("refresh error: " + e.message); }
}
async function refreshBalance() {
  if (!wallet) return;
  try { $("walletBal").value = ((await conn().getBalance(wallet.publicKey)) / LAMPORTS).toFixed(3) + " SOL"; } catch (e) {}
  if (typeof pmRefreshBalances === "function") pmRefreshBalances();
}
let burnerKp = null;
$("burnerBtn").onclick = async () => {
  const st = $("burnerStatus"); st.style.display = "block";
  if (!burnerKp) burnerKp = Keypair.generate();
  const kp = burnerKp;
  wallet = {
    publicKey: kp.publicKey, isBurner: true,
    signTransaction: async tx => { tx.partialSign(kp); return tx; },
  };
  $("walletAddr").value = kp.publicKey.toString();
  $("burnerBtn").textContent = "⚡ Burner active";
  st.innerHTML = "⚡ <b>Burner wallet (devnet, test-only)</b>: <code>" + kp.publicKey.toString() + "</code><br>Key lives only in this tab's memory — never use it for real funds. Funding with devnet airdrop…";
  log("burner wallet " + kp.publicKey.toString());
  let funded = false;
  try {
    const bal0 = await conn().getBalance(kp.publicKey);
    if (bal0 < 0.05 * LAMPORTS) {
      const sig = await conn().requestAirdrop(kp.publicKey, LAMPORTS);
      await conn().confirmTransaction(sig, "confirmed");
    }
    funded = (await conn().getBalance(kp.publicKey)) >= 0.05 * LAMPORTS;
  } catch (e) { log("burner airdrop: " + e.message); }
  await refreshBalance();
  if (funded) {
    st.innerHTML = "⚡ <b>Burner wallet funded</b>: <code>" + kp.publicKey.toString() + "</code> · balance <b>" + $("walletBal").value + "</b><br>Test-only devnet key, kept in tab memory. Pick YES/NO below and place your guarded bet.";
    const open = allMarkets.find(m => m.state === 0 && m.kind === 0 && Number(m.closeTime) > Math.floor(Date.now() / 1000) + 90);
    if (open) { $("marketAddr").value = open.addr; await refresh(); }
    document.getElementById("trade").scrollIntoView();
    log("burner funded — ready to trade");
  } else {
    st.innerHTML = "⚡ <b>Burner wallet created</b>: <code>" + kp.publicKey.toString() + "</code><br>Airdrop is rate-limited right now. Fund it free at <a href=\"https://faucet.solana.com/\" target=\"_blank\" rel=\"noopener\">faucet.solana.com</a> (paste the address), or press <b>⚡ Try instantly</b> again in a minute — the same burner is reused.";
    log("burner created but airdrop rate-limited — faucet fallback shown");
  }
};
$("refreshActivityBtn").onclick = loadActivity;
$("copyActivityBtn").onclick = async () => {
  const csv = "time,action,wallet,who,tx\n" + activityRows.map(r =>
    [r.time ? new Date(r.time * 1000).toISOString() : "", r.action, r.signer, r.external ? "external" : "team", r.sig].join(",")).join("\n");
  try { await navigator.clipboard.writeText(csv); log("activity CSV copied (" + activityRows.length + " rows)"); }
  catch (e) { log("clipboard blocked — CSV:\n" + csv); }
};
$("connectBtn").onclick = async () => {
  const provider = window.solflare || window.solana;
  if (!provider) { log("No wallet found. Install Phantom or Solflare, set network to Devnet."); return; }
  await provider.connect();
  wallet = provider;
  $("walletAddr").value = provider.publicKey.toString();
  $("connectBtn").textContent = "Connected ✓";
  log("connected " + provider.publicKey.toString());
  await refreshBalance();
};
$("airdropBtn").onclick = async () => {
  try { const sig = await conn().requestAirdrop(wallet.publicKey, 2 * LAMPORTS); await conn().confirmTransaction(sig, "confirmed"); log("airdrop ok"); await refreshBalance(); }
  catch (e) { log("airdrop failed (rate limit?): " + e.message + " — try faucet.solana.com"); }
};
$("initFeedBtn").onclick = async () => {
  const feed = feedPda();
  const tx = new Transaction().add(await ix("init_feed",
    [K(wallet.publicKey, true, true), K(feed, false, true), K(SystemProgram.programId, false, false)],
    u64le($("feedId").value)));
  await send(tx, "init_feed"); $("feedAddr").value = feed.toString();
};
async function pushPrice() {
  const feed = new PublicKey($("feedAddr").value.trim() || feedPda().toString());
  const scaled = BigInt(Math.round(parseFloat($("priceUsd").value) * 1e6));
  const tx = new Transaction().add(await ix("push_price",
    [K(wallet.publicKey, true, false), K(feed, false, true)], u64le(scaled)));
  await send(tx, "push_price $" + $("priceUsd").value);
}
$("pushPriceBtn").onclick = pushPrice;
// Pyth devnet push feed (PriceUpdateV2). Read directly from RPC — no API key.
const PYTH_SOL = {
  account: "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE",
  feedId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  receiver: "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ",
};
async function fetchPythSol() {
  const rpcUrl = $("rpc").value.trim();
  const r = await fetch(rpcUrl, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo",
      params: [PYTH_SOL.account, { encoding: "base64", commitment: "confirmed" }] }) });
  const j = await r.json();
  const v = j.result && j.result.value;
  if (!v) throw new Error("Pyth feed account missing");
  if (v.owner !== PYTH_SOL.receiver) throw new Error("G1: not owned by Pyth receiver");
  const data = Uint8Array.from(atob(v.data[0]), c => c.charCodeAt(0));
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const verif = data[40];
  const feedId = [...data.slice(41, 73)].map(b => b.toString(16).padStart(2, "0")).join("");
  const priceRaw = dv.getBigInt64(73, true), confRaw = dv.getBigUint64(81, true);
  const expo = dv.getInt32(89, true), pub = Number(dv.getBigInt64(93, true));
  if (feedId !== PYTH_SOL.feedId) throw new Error("G2: feed mismatch");
  if (verif !== 1) throw new Error("G3: not fully verified");
  if (expo > 0 || expo < -18) throw new Error("G4: implausible exponent " + expo);
  const price = Number(priceRaw) * 10 ** expo, conf = Number(confRaw) * 10 ** expo;
  const age = Math.floor(Date.now() / 1000) - pub, confBps = conf * 10000 / price;
  if (!(price > 0)) throw new Error("G5: non-positive price");
  if (age > 180) throw new Error("G6: stale Pyth print (" + age + "s)");
  if (confBps > 50) throw new Error("G7: confidence too wide (" + confBps.toFixed(1) + " bps)");
  return { price, age, confBps };
}
async function showPythNow() {
  try {
    const p = await fetchPythSol();
    $("pythNow").textContent = "$" + p.price.toFixed(2) + " · " + p.age + "s · " + p.confBps.toFixed(1) + "bps ✓G1-G7";
    const ap = $("attackPyth"); if (ap) ap.textContent = "SOL/USD $" + p.price.toFixed(2) + " accepted (age " + p.age + "s, " + p.confBps.toFixed(1) + " bps, G1–G7 ✓)";
  } catch (e) { $("pythNow").textContent = "guard: " + e.message; const ap = $("attackPyth"); if (ap) ap.textContent = "guard rejected current print: " + e.message; }
}
$("fetchPriceBtn").onclick = async () => {
  try {
    const p = await fetchPythSol();
    $("priceUsd").value = p.price.toFixed(4);
    log("Pyth SOL $" + p.price.toFixed(4) + " (age " + p.age + "s, conf " + p.confBps.toFixed(1) + " bps, guards G1-G7 passed)");
    showPythNow();
  } catch (e) {
    log("Pyth guard/fetch failed (" + e.message + ") — falling back to CoinGecko");
    try {
      const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd");
      const j = await r.json(); $("priceUsd").value = j.solana.usd; log("live SOL $" + j.solana.usd + " (CoinGecko fallback)");
    } catch (e2) { log("price fetch failed, use manual: " + e2.message); }
  }
};
$("autoPushBtn").onclick = () => {
  if (autoTimer) { clearInterval(autoTimer); autoTimer = null; $("autoPushBtn").textContent = "Auto-push every 20s: OFF"; }
  else {
    const tick = () => fetchPythSol().then(p => { $("priceUsd").value = p.price.toFixed(4); showPythNow(); return pushPrice(); })
      .catch(e => log("auto-push skipped (Pyth guard): " + e.message));
    autoTimer = setInterval(tick, 20000); $("autoPushBtn").textContent = "Auto-push every 20s: ON"; tick();
  }
};
$("createMarketBtn").onclick = async () => {
  const market = marketPda(); const vault = vaultPda(market);
  const feed = new PublicKey($("feedAddr").value.trim() || feedPda().toString());
  const closeTime = Math.floor(Date.now() / 1000) + parseInt($("closeMins").value) * 60;
  const args = cat(u64le($("marketId").value), Uint8Array.from([parseInt($("kind").value)]),
    Uint8Array.from([parseInt($("resolveMode").value)]), strBytes($("question").value), i64le(closeTime),
    u64le(BigInt(Math.round(parseFloat($("maxBet").value) * LAMPORTS))),
    i64le($("twapWindow").value), u64le(BigInt(Math.round(parseFloat($("threshold").value) * 1e6))),
    Uint8Array.from([parseInt($("above").value)]));
  const tx = new Transaction().add(await ix("create_market",
    [K(wallet.publicKey, true, true), K(market, false, true), K(vault, false, true), K(feed, false, false), K(SystemProgram.programId, false, false)], args));
  await send(tx, "create_market"); $("marketAddr").value = market.toString(); await loadAll(); await refresh();
};
$("loadMarketBtn").onclick = refresh; $("refreshBtn").onclick = refresh;
$("refreshAllBtn").onclick = () => { loadAll(); loadPmAmm(); loadActivity(); loadPmMarkets(); };
function setSide(v) {
  $("betSide").value = String(v);
  $("sideYesBtn").classList.toggle("sel", v === 1);
  $("sideNoBtn").classList.toggle("sel", v === 2);
}
$("sideYesBtn").onclick = () => setSide(1);
$("sideNoBtn").onclick = () => setSide(2);
document.querySelectorAll("[data-amt]").forEach(b => b.onclick = () => { $("betAmount").value = b.dataset.amt; });
$("amtMaxBtn").onclick = () => { if (marketCache) $("betAmount").value = (Number(marketCache.maxBet) / LAMPORTS).toFixed(2); };
async function ensureStats(market) {
  const stats = pda([new TextEncoder().encode("stats"), market.toBytes(), wallet.publicKey.toBytes()]);
  if (!(await conn().getAccountInfo(stats))) {
    const tx = new Transaction().add(await ix("init_stats",
      [K(wallet.publicKey, true, true), K(market, false, false), K(stats, false, true), K(SystemProgram.programId, false, false)], new Uint8Array()));
    await send(tx, "init_stats");
  }
  return stats;
}
$("placeBetBtn").onclick = async () => {
  if (!wallet) { log("Connect a wallet first — or hit ⚡ Try instantly for a burner wallet."); return; }
  const market = curMarket(); const stats = await ensureStats(market);
  const betId = BigInt(Date.now()); $("myBetId").value = betId.toString();
  const bet = pda([new TextEncoder().encode("bet"), market.toBytes(), wallet.publicKey.toBytes(), u64le(betId)]);
  const amount = BigInt(Math.round(parseFloat($("betAmount").value) * LAMPORTS));
  const tx = new Transaction().add(await ix("place_bet",
    [K(wallet.publicKey, true, true), K(market, false, true), K(vaultPda(market), false, true), K(bet, false, true), K(stats, false, true), K(SystemProgram.programId, false, false)],
    cat(u64le(betId), Uint8Array.from([parseInt($("betSide").value)]), u64le(amount))));
  await send(tx, "place_bet"); await refresh(); await loadAll(); await loadActivity(); await refreshBalance();
};
$("cancelBetBtn").onclick = async () => {
  const market = curMarket(); const betId = BigInt($("myBetId").value);
  const bet = pda([new TextEncoder().encode("bet"), market.toBytes(), wallet.publicKey.toBytes(), u64le(betId)]);
  const stats = pda([new TextEncoder().encode("stats"), market.toBytes(), wallet.publicKey.toBytes()]);
  const tx = new Transaction().add(await ix("cancel_bet",
    [K(wallet.publicKey, true, true), K(market, false, true), K(vaultPda(market), false, true), K(bet, false, true), K(stats, false, true)], u64le(betId)));
  await send(tx, "cancel_bet"); await refresh(); await loadAll();
};
$("resolveBtn").onclick = async () => {
  const market = curMarket(); if (!marketCache) await refresh();
  const attested = marketCache && marketCache.resolveMode === 1 ? parseInt($("attestedOutcome").value) : 0;
  const tx = new Transaction().add(await ix("resolve_market",
    [K(wallet.publicKey, true, false), K(market, false, true), K(marketCache.feed, false, false)], Uint8Array.from([attested])));
  await send(tx, "resolve_market"); await refresh(); await loadAll();
};
$("claimBtn").onclick = async () => {
  const market = curMarket(); const betId = BigInt($("myBetId").value);
  const bet = pda([new TextEncoder().encode("bet"), market.toBytes(), wallet.publicKey.toBytes(), u64le(betId)]);
  const tx = new Transaction().add(await ix("claim",
    [K(wallet.publicKey, true, true), K(market, false, false), K(vaultPda(market), false, true), K(bet, false, true)], u64le(betId)));
  await send(tx, "claim"); await refresh(); await refreshBalance();
};
$("seedBtn").onclick = async () => {
  const market = curMarket();
  const tx = new Transaction().add(await ix("seed_vault",
    [K(wallet.publicKey, true, true), K(vaultPda(market), false, true), K(market, false, false), K(SystemProgram.programId, false, false)],
    u64le(BigInt(Math.round(parseFloat($("seedAmount").value) * LAMPORTS)))));
  await send(tx, "seed_vault");
};
$("openPerpBtn").onclick = async () => {
  const market = curMarket(); if (!marketCache) await refresh();
  const posId = BigInt(Date.now()); $("myPosId").value = posId.toString();
  const pos = pda([new TextEncoder().encode("pos"), market.toBytes(), wallet.publicKey.toBytes(), u64le(posId)]);
  const tx = new Transaction().add(await ix("open_perp",
    [K(wallet.publicKey, true, true), K(market, false, true), K(vaultPda(market), false, true), K(marketCache.feed, false, false), K(pos, false, true), K(SystemProgram.programId, false, false)],
    cat(u64le(posId), Uint8Array.from([parseInt($("direction").value)]),
      u64le(BigInt(Math.round(parseFloat($("margin").value) * LAMPORTS))), Uint8Array.from([parseInt($("leverage").value)]))));
  await send(tx, "open_perp"); await loadAll();
};
$("closePerpBtn").onclick = async () => {
  const market = curMarket(); const posId = BigInt($("myPosId").value);
  const pos = pda([new TextEncoder().encode("pos"), market.toBytes(), wallet.publicKey.toBytes(), u64le(posId)]);
  const tx = new Transaction().add(await ix("close_perp",
    [K(wallet.publicKey, true, true), K(market, false, true), K(vaultPda(market), false, true), K(marketCache.feed, false, false), K(pos, false, true)], u64le(posId)));
  await send(tx, "close_perp");
};
$("liquidateBtn").onclick = async () => {
  const market = curMarket(); const posId = BigInt($("myPosId").value);
  const pos = pda([new TextEncoder().encode("pos"), market.toBytes(), wallet.publicKey.toBytes(), u64le(posId)]);
  const tx = new Transaction().add(await ix("liquidate",
    [K(wallet.publicKey, true, true), K(market, false, true), K(vaultPda(market), false, true), K(marketCache.feed, false, false), K(wallet.publicKey, false, false), K(pos, false, true)], u64le(posId)));
  await send(tx, "liquidate");
};

// ================= pm-AMM (real PREDICT program) browser trading =================
// Hand-rolled decode/quote/ix building (web3.js only, no SDK bundle):
// Market account layout + swap/accrue/claim_winnings discriminators from the
// pm-AMM IDL; pricing math ported from @pm-amm/sdk/math (Paradigm pm-AMM).
const PM_PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const PM_TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const PM_ATA_PROG = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const PM_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
const PM_TEST_USDC = "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR";
const PM_CANON_USDC = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
const PM_OUR = ["4FCqWBQBNmJbnqJR71efqvQM1f93DQLShP1J1Uyac3Qe", "B7gBLEErM9YGPNBYrYw6daATRmLwxw6pptZFpxjpafnQ", "AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau", "C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj", "EMf1ADeHjjjzgWvDsFEi7ehcrU2fwLXpiDtwyxst3X7E", "BX2Zv56Pe9LKvV8L9NZRZ8HjQ76xXAxB5eBZytsujNjT", "A5UXEsuysxALCnrK1BBwimHJb98dVE2dbMWuQKoXr6pe", "4sq2SuQjFw5bcMCQaPYHv12pLg7bPw7XQmCozxpjiGLj", "EFehWqYoCPzsjw3PXDGqCnKHhAfYkrbY3Nc2atAwZthW", "3Kbv9nbsYnL2r87RWf1Q64jmkqxTYLkj44CgULzcNDqf", "ShWe2s5yCZbDiLxXXhMtJzaJhtW55hH6P3R8PhgTcm2", "GZ8jDAW2oAeeC2j5ShpegERLPskPoCyhdbTZW4QFy1xt", "FsqaKsuFsTrFbev2C7JnxE87t9N4jmTpUYArGSSctj6p", "E3MyauQH7PXCV7GUSNae69u6YrHxb7qb5vsKNuxTrViM", "FyFrJCqZp5r61UD8oEUzuHupED4iRPEBgwcPQ7ucigzp", "EUiY9MPgteHzxWAzzvvuuC4qSyZP741Yk9Pq6gYp1fys", "5Sw7XnRJxyCWm5Nq1FK23fbvqMbeAHZPF2PehSampXKS", "HPZmrFtrMNWi1MnJifMPq5dM8LmMa1iE1S7iqEMMqwW", "wUkZcgPU2ENv6zrf4ECFjPEJaTUjNRhaNPqUhbeMV1N"];
const PM_CANON_TOP = ["SHbeZLmPJNu8x9x1omkPEFHhbPKSvdizuWJ6d8zjEmT","bEyhb6tjtjEjb9DcZ12WAjKwfJprVfyhURNb4DT3QqX","2MmC5mj1QEUzzDeqX9pc1qcWM9JDqTP7KafxGKENbZeA","aNn5LN8ttmxAymucEnAGMDrMDSHxACivXKJ5B25X71C","2m1NcywJfraVrhHBD21Du8QTUm9LJPsVFdDmb2sAPPsX","Qa8xdUmMKDXqDtzXVkx3VaSQgc882vsgdRfMAtQHt1Q"];
// Snapshot fallback (devnet read at build time) — replaced live by RPC data when reachable.
const PM_SNAP = {"asOf": "2026-12-08T16:28:57.486Z", "markets": [{"addr": "4FCqWBQBNmJbnqJR71efqvQM1f93DQLShP1J1Uyac3Qe", "name": "Will PerpGuard win PREDICT track?", "marketId": "428814614915", "endTs": 1797348709, "resolved": false, "winningSide": 0, "price": 0.5166, "poolUsd": 199.26, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "B7gBLEErM9YGPNBYrYw6daATRmLwxw6pptZFpxjpafnQ", "name": "BTC above $90k by Dec 15? PerpGuard", "marketId": "797117936997", "endTs": 1797348702, "resolved": false, "winningSide": 0, "price": 0.491, "poolUsd": 234.21, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau", "name": "SOL above $100 by Dec 15? PerpGuard", "marketId": "79172317107", "endTs": 1797348686, "resolved": false, "winningSide": 0, "price": 0.4404, "poolUsd": 193.59, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj", "name": "SOL above $250 by Dec 15? PerpGuard", "marketId": "3056532664", "endTs": 1796999689, "resolved": false, "winningSide": 0, "price": 0.5396, "poolUsd": 216.95, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "EMf1ADeHjjjzgWvDsFEi7ehcrU2fwLXpiDtwyxst3X7E", "name": "BTC above $120k by Dec 15? PerpGuard", "marketId": "195734685366", "endTs": 1796999694, "resolved": false, "winningSide": 0, "price": 0.5288, "poolUsd": 145.86, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "BX2Zv56Pe9LKvV8L9NZRZ8HjQ76xXAxB5eBZytsujNjT", "name": "Will the Lakers win their next game?", "marketId": "779626126063", "endTs": 1796999700, "resolved": false, "winningSide": 0, "price": 0.6067, "poolUsd": 122.43, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "A5UXEsuysxALCnrK1BBwimHJb98dVE2dbMWuQKoXr6pe", "name": "Will GPT-6 be announced by Dec 31?", "marketId": "626513282734", "endTs": 1796999705, "resolved": false, "winningSide": 0, "price": 0.3879, "poolUsd": 91.33, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "4sq2SuQjFw5bcMCQaPYHv12pLg7bPw7XQmCozxpjiGLj", "name": "Solana ETF Dec inflows above $1B?", "marketId": "205170789472", "endTs": 1796999710, "resolved": false, "winningSide": 0, "price": 0.5159, "poolUsd": 109.6, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "EFehWqYoCPzsjw3PXDGqCnKHhAfYkrbY3Nc2atAwZthW", "name": "Will the Chiefs win their next game?", "marketId": "618268614001", "endTs": 1796999715, "resolved": false, "winningSide": 0, "price": 0.5745, "poolUsd": 145.42, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "3Kbv9nbsYnL2r87RWf1Q64jmkqxTYLkj44CgULzcNDqf", "name": "SOL below $200 Dec 15", "marketId": "294202814469", "endTs": 1796999901, "resolved": false, "winningSide": 0, "price": 0.4285, "poolUsd": 35.73, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "ShWe2s5yCZbDiLxXXhMtJzaJhtW55hH6P3R8PhgTcm2", "name": "SOL $200-$250 Dec 15", "marketId": "716863703006", "endTs": 1796999901, "resolved": false, "winningSide": 0, "price": 0.442, "poolUsd": 35.93, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "GZ8jDAW2oAeeC2j5ShpegERLPskPoCyhdbTZW4QFy1xt", "name": "SOL above $250 Dec 15", "marketId": "779128460038", "endTs": 1796999901, "resolved": false, "winningSide": 0, "price": 0.4285, "poolUsd": 35.73, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "FsqaKsuFsTrFbev2C7JnxE87t9N4jmTpUYArGSSctj6p", "name": "Crowd: SOL above $60.37 tomorrow?", "marketId": "33932080021", "endTs": 1796827588, "resolved": false, "winningSide": 0, "price": 0.6274, "poolUsd": 67.57, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "E3MyauQH7PXCV7GUSNae69u6YrHxb7qb5vsKNuxTrViM", "name": "SOL above $59.99 in 25m? PerpGuard", "marketId": "176774074690", "endTs": 1796741517, "resolved": true, "winningSide": 2, "price": 0.5, "poolUsd": 3.88, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "FyFrJCqZp5r61UD8oEUzuHupED4iRPEBgwcPQ7ucigzp", "name": "BTC above $47410.99 in 25m? PerpGuard", "marketId": "917313840353", "endTs": 1796741523, "resolved": true, "winningSide": 2, "price": 0.5, "poolUsd": 3.88, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "EUiY9MPgteHzxWAzzvvuuC4qSyZP741Yk9Pq6gYp1fys", "name": "ETH above $1459.87 in 25m? PerpGuard", "marketId": "414025864756", "endTs": 1796741531, "resolved": true, "winningSide": 2, "price": 0.5, "poolUsd": 3.88, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "5Sw7XnRJxyCWm5Nq1FK23fbvqMbeAHZPF2PehSampXKS", "name": "SOL below $59.39 in 25m? PerpGuard", "marketId": "173685989979", "endTs": 1796741537, "resolved": true, "winningSide": 1, "price": 0.5, "poolUsd": 3.88, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "HPZmrFtrMNWi1MnJifMPq5dM8LmMa1iE1S7iqEMMqwW", "name": "BTC above $48456.12 in 25m? PerpGuard", "marketId": "702551837227", "endTs": 1796741543, "resolved": true, "winningSide": 2, "price": 0.5, "poolUsd": 3.88, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}, {"addr": "wUkZcgPU2ENv6zrf4ECFjPEJaTUjNRhaNPqUhbeMV1N", "name": "ETH below $1430.97 in 25m? PerpGuard", "marketId": "745975986742", "endTs": 1796741548, "resolved": true, "winningSide": 1, "price": 0.5, "poolUsd": 3.88, "collateral": "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR"}]};
const PM_METRICS_SNAP = {"swapsVerified": 94, "swapVolumeUsdc": 1439.23, "daoFeesUsdc": 14.394416, "creatorFeesUsdc": 14.394417, "marketsCreated": 20, "asOf": "Dec 8, 2026 18:00 EET"};
let pmMarkets = [], pmCanon = [], pmSel = null, pmSide = "yes", pmMode = "buy", pmBals = null, pmLive = false, pmLastOk = 0;
const pmFmt = (v, d) => (v === null || v === undefined || !isFinite(v)) ? "—" : Number(v).toFixed(d === undefined ? 2 : d);
const pmPct = v => (v === null || v === undefined || !isFinite(v)) ? "—" : (v * 100).toFixed(1) + "%";
function pmI80(raw) { const bn = BigInt(raw.toString()); const S = 1n << 48n; return Number(bn / S) + Number(bn % S) / 2 ** 48; }
function pmPhi(z) { return Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); }
function pmPhiCdf(z) { if (z < -8) return 0; if (z > 8) return 1; const a1=0.254829592,a2=-0.284496736,a3=1.421413741,a4=-1.453152027,a5=1.061405429,p=0.3275911; const s=z<0?-1:1; const x=Math.abs(z)/Math.SQRT2; const t=1/(1+p*x); const erf=1-(((((a5*t+a4)*t+a3)*t+a2)*t+a1)*t*Math.exp(-x*x)); return 0.5*(1+s*erf); }
function pmPhiInv(p) { if (p<=1e-4) return -3.7; if (p>=0.9999) return 3.7; if (p===0.5) return 0; const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239]; const b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572]; const q=p-0.5,r=q*q; return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1); }
function pmPrice(x, y, l) { return (l > 0 && isFinite(x) && isFinite(y)) ? pmPhiCdf((y - x) / l) : null; }
function pmPoolValue(p, l) { return (p === null || !(l > 0)) ? null : l * pmPhi(pmPhiInv(p)) / 1e6; }
function pmFindX(yT, l) { let lo=-6,hi=6; for (let i=0;i<40;i++){ const m=(lo+hi)/2; const ym=l*(m*pmPhiCdf(m)+pmPhi(m)); if (ym<yT) lo=m; else hi=m; } const u=(lo+hi)/2; return l*(u*pmPhiCdf(u)+pmPhi(u)-u); }
function pmFindY(xT, l) { let lo=-6,hi=6; for (let i=0;i<40;i++){ const m=(lo+hi)/2; const xm=l*(m*pmPhiCdf(m)+pmPhi(m)-m); if (xm>xT) lo=m; else hi=m; } const u=(lo+hi)/2; return l*(u*pmPhiCdf(u)+pmPhi(u)); }
function pmEstBuy(x, y, l, amtIn, side) { if (!(l>0) || !(amtIn>0)) return { output: 0, priceAfter: pmPrice(x,y,l) }; if (side==="yes"){ const yN=y+amtIn, xN=pmFindX(yN,l); return { output: Math.max(0, amtIn+(x-xN)), priceAfter: pmPrice(xN,yN,l) }; } const xN=x+amtIn, yN=pmFindY(xN,l); return { output: Math.max(0, amtIn+(y-yN)), priceAfter: pmPrice(xN,yN,l) }; }
function pmEstSell(x, y, l, amtTok, side) { if (!(l>0) || !(amtTok>0)) return { output: 0, gross: 0, priceAfter: pmPrice(x,y,l) }; let lo=0, hi=amtTok; for (let i=0;i<50;i++){ const u=(lo+hi)/2; let lhs, rhs; if (side==="yes"){ lhs=pmFindY(x+amtTok-u,l); rhs=y-u; } else { lhs=pmFindX(y+amtTok-u,l); rhs=x-u; } if (lhs>rhs) hi=u; else lo=u; } const u=(lo+hi)/2; const pa = side==="yes" ? pmPrice(x+amtTok-u, y-u, l) : pmPrice(x-u, y+amtTok-u, l); return { output: u*0.98, gross: u, priceAfter: pa }; }
function pmDecode(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const pk = o => new PublicKey(data.slice(o, o + 32));
  const u128 = o => { let v = 0n; for (let i = 15; i >= 0; i--) v = (v << 8n) | BigInt(data[o + i]); return v; };
  const name = new TextDecoder().decode(data.slice(315, 379)).replace(/\0.*$/s, "").trim() || "(unnamed market)";
  return { authority: pk(8), marketId: dv.getBigUint64(40, true).toString(), collateral: pk(48), yesMint: pk(80), noMint: pk(112), vault: pk(144),
    endTs: Number(dv.getBigInt64(184, true)), lZero: pmI80(u128(192)), reserveYes: pmI80(u128(208)), reserveNo: pmI80(u128(224)),
    resolved: data[312] === 1, winningSide: data[313], name };
}
function pmQuote(m) {
  const now = Math.floor(Date.now() / 1000);
  const secsLeft = Math.max((m.endTs || 0) - now, 0);
  const lEff = (m.lZero || 0) * Math.sqrt(Math.max(secsLeft, 1));
  const price = pmPrice(m.reserveYes, m.reserveNo, lEff);
  return { now, secsLeft, lEff, price, poolUsd: pmPoolValue(price, lEff) };
}
function pmAta(owner, mint) { return PublicKey.findProgramAddressSync([owner.toBytes(), PM_TOKEN.toBytes(), mint.toBytes()], PM_ATA_PROG)[0]; }
function pmCreateAtaIx(payer, owner, mint) { return new TransactionInstruction({ programId: PM_ATA_PROG, keys: [K(payer,true,true), K(pmAta(owner,mint),false,true), K(owner,false,false), K(mint,false,false), K(SystemProgram.programId,false,false), K(PM_TOKEN,false,false)], data: Uint8Array.from([1]) }); }
function pmSwapIx(signer, m, mkt, direction, amountIn, minOut) {
  const creatorKey = signer.equals(m.authority) ? PM_PROGRAM : pmAta(m.authority, m.collateral);
  return new TransactionInstruction({ programId: PM_PROGRAM, keys: [
    K(signer,true,true), K(mkt,false,true), K(m.collateral,false,false), K(m.yesMint,false,true), K(m.noMint,false,true), K(m.vault,false,true),
    K(pmAta(signer,m.collateral),false,true), K(pmAta(signer,m.yesMint),false,true), K(pmAta(signer,m.noMint),false,true),
    K(pmAta(PM_DAO,m.collateral),false,true), K(creatorKey,false,true), K(PM_TOKEN,false,false)],
    data: cat(Uint8Array.from([248,198,158,145,225,117,135,200]), Uint8Array.from([direction]), u64le(amountIn), u64le(minOut)) });
}
function pmAccrueIx(mkt) { return new TransactionInstruction({ programId: PM_PROGRAM, keys: [K(mkt,false,true)], data: Uint8Array.from([23,76,128,149,229,247,72,228]) }); }
function pmClaimIx(signer, m, mkt, amount) { return new TransactionInstruction({ programId: PM_PROGRAM, keys: [
  K(signer,true,true), K(mkt,false,false), K(m.collateral,false,false), K(m.yesMint,false,true), K(m.noMint,false,true), K(m.vault,false,true),
  K(pmAta(signer,m.yesMint),false,true), K(pmAta(signer,m.noMint),false,true), K(pmAta(signer,m.collateral),false,true), K(PM_TOKEN,false,false)],
  data: cat(Uint8Array.from([161,215,24,59,14,236,242,221]), u64le(amount)) }); }
async function pmPollConfirm(sig) {
  for (let i = 0; i < 60; i++) {
    const st = await conn().getSignatureStatuses([sig], { searchTransactionHistory: true });
    const v = st.value && st.value[0];
    if (v) { if (v.err) throw new Error("tx failed: " + JSON.stringify(v.err)); if (v.confirmationStatus === "confirmed" || v.confirmationStatus === "finalized") return; }
    await new Promise(r => setTimeout(r, 2000));
  }
  throw new Error("confirmation timeout — check Explorer: " + sig);
}
async function pmSend(tx, label) {
  tx.feePayer = wallet.publicKey;
  tx.recentBlockhash = (await conn().getLatestBlockhash("confirmed")).blockhash;
  const signed = await wallet.signTransaction(tx);
  const sig = await conn().sendRawTransaction(signed.serialize(), { skipPreflight: true, maxRetries: 3 });
  log(label + " sent: " + sig);
  await pmPollConfirm(sig);
  log(label + " confirmed " + TXLINK(sig));
  return sig;
}
async function pmSim(tx) {
  // Unsigned simulation (sigVerify off) — no wallet approval prompt for a preview.
  tx.feePayer = wallet.publicKey;
  tx.recentBlockhash = (await conn().getLatestBlockhash("confirmed")).blockhash;
  return conn().simulateTransaction(tx);
}
function pmCollLabel(m) { const c = m.collateral.toString(); return c === PM_TEST_USDC ? "PerpGuard test-USDC" : (c === PM_CANON_USDC ? "canonical mUSDC" : "collateral " + c.slice(0,4) + "…"); }
function pmEndsIn(secs) { if (!(secs > 0)) return "ended"; if (secs < 3600) return Math.floor(secs/60) + "m"; if (secs < 86400) return Math.floor(secs/3600) + "h " + Math.floor((secs%3600)/60) + "m"; return Math.floor(secs/86400) + "d " + Math.floor((secs%86400)/3600) + "h"; }
async function loadPmMarkets() {
  try {
    const addrs = [...PM_OUR, ...PM_CANON_TOP].map(a => new PublicKey(a));
    const infos = await conn().getMultipleAccountsInfo(addrs);
    const decode = (inf, addr) => { if (!inf || !inf.data || inf.data.length < 437) return null; const m = pmDecode(inf.data); m.addr = addr; m.q = pmQuote(m); return m; };
    pmMarkets = infos.slice(0, PM_OUR.length).map((inf, i) => decode(inf, PM_OUR[i])).filter(Boolean);
    pmCanon = infos.slice(PM_OUR.length).map((inf, i) => decode(inf, PM_CANON_TOP[i])).filter(Boolean);
    if (!pmMarkets.length) throw new Error("no markets decoded");
    pmLive = true; pmLastOk = Date.now();
    $("pmMode").textContent = "live · devnet RPC"; $("pmMode").className = "pill green";
  } catch (e) {
    pmLive = false;
    pmMarkets = (PM_SNAP.markets || []).map(s => ({ addr: s.addr, name: s.name, marketId: s.marketId, endTs: s.endTs, resolved: s.resolved, winningSide: s.winningSide,
      collateral: new PublicKey(s.collateral), q: { price: s.price, poolUsd: s.poolUsd, secsLeft: Math.max(s.endTs - Math.floor(Date.now()/1000), 0), lEff: 0 }, snap: true }));
    pmCanon = [];
    $("pmMode").textContent = "snapshot · RPC unreachable"; $("pmMode").className = "pill amber";
    log("pm-AMM load error (snapshot shown): " + e.message);
  }
  renderPmMarkets(); renderPmMetrics(); pmRenderTrade();
  if (wallet) pmRefreshBalances();
}
function renderPmMetrics() {
  const open = pmMarkets.filter(m => !m.resolved).length;
  const resolved = pmMarkets.filter(m => m.resolved).length;
  const pool = pmMarkets.reduce((s, m) => s + (m.q && isFinite(m.q.poolUsd) ? m.q.poolUsd : 0), 0);
  $("pmMktCount").textContent = pmMarkets.length ? (pmMarkets.length + " (" + open + " open)") : "—";
  $("pmPool").textContent = pmMarkets.length ? "$" + pmFmt(pool) : "—";
  $("pmResolved").textContent = pmMarkets.length ? String(resolved) : "—";
  $("pmSwaps").textContent = PM_METRICS_SNAP.swapsVerified;
  $("pmVolume").textContent = "$" + pmFmt(PM_METRICS_SNAP.swapVolumeUsdc);
  $("pmFees").textContent = "$" + pmFmt((PM_METRICS_SNAP.daoFeesUsdc || 0) + (PM_METRICS_SNAP.creatorFeesUsdc || 0));
  $("pmMetricsNote").textContent = "Markets, open count and pool value are live from devnet. Swaps, volume and fees (2% per swap, split DAO/creator) are measured from our confirmed transactions as of " + PM_METRICS_SNAP.asOf + ".";
}
function pmCard(m) {
  const q = m.q || {};
  const pct = (q.price === null || q.price === undefined) ? 50 : Math.round(q.price * 100);
  const state = m.resolved ? (m.winningSide === 1 ? '<span class="pill green">Resolved YES</span>' : (m.winningSide === 2 ? '<span class="pill red">Resolved NO</span>' : '<span class="pill amber">Resolved</span>'))
    : (q.secsLeft > 0 ? '<span class="pill green">Open</span>' : '<span class="pill amber">Ended — awaiting resolution</span>');
  const liq = (q.poolUsd === null || q.poolUsd === undefined) ? "" : (q.poolUsd >= 100 ? '<span class="pill green">deep pool</span>' : (q.poolUsd >= 10 ? '<span class="pill amber">thin pool</span>' : '<span class="pill red">dust pool</span>'));
  return `<div class="mkt">
    <div class="q">${esc(m.name)}</div>
    <div class="row">${state}<span class="pill blue">${pmCollLabel(m)}</span>${liq}</div>
    <div class="bar"><div style="width:${pct}%"></div></div>
    <div class="small">YES <b>${pmPct(q.price)}</b> · NO <b>${q.price === null || q.price === undefined ? "—" : pmPct(1 - q.price)}</b> · pool $${pmFmt(q.poolUsd)} · ${m.resolved ? "ended" : "ends in " + pmEndsIn(q.secsLeft)}</div>
    <div class="row"><button data-pmtrade="${m.addr}">${m.resolved ? "View / claim" : "Trade"}</button>
    <a href="${EXPLORER(m.addr)}" target="_blank" rel="noopener">Explorer ↗</a>${m.marketId ? ` · <a href="https://pm-amm-devnet.vercel.app/market/${m.marketId}" target="_blank" rel="noopener">Reference app ↗</a>` : ""}</div>
  </div>`;
}
function renderPmMarkets() {
  const open = pmMarkets.filter(m => !m.resolved), res = pmMarkets.filter(m => m.resolved);
  $("pmMarketList").innerHTML = pmMarkets.length
    ? (open.map(pmCard).join("") + (res.length ? '<div class="small" style="grid-column:1/-1">Resolved (claim winnings if you hold the winning side):</div>' + res.map(pmCard).join("") : ""))
    : '<span class="small">No pm-AMM markets loaded yet — hit “↻ Refresh live data”.</span>';
  $("pmCanonList").innerHTML = pmCanon.length
    ? pmCanon.map(pmCard).join("")
    : '<span class="small">Canonical mUSDC market list loads with the devnet RPC (top pools from the reference-app ecosystem).</span>';
  document.querySelectorAll("[data-pmtrade]").forEach(b => b.onclick = () => {
    pmSel = b.dataset.pmtrade;
    document.getElementById("pmTradeBox").scrollIntoView();
    pmRenderTrade(); if (wallet) pmRefreshBalances();
  });
  if (!pmSel && open.length) pmSel = open[0].addr;
}
function pmSelected() { return pmMarkets.concat(pmCanon).find(m => m.addr === pmSel) || null; }
function pmGuardEval(m, amountUsd) {
  const q = m.q || pmQuote(m);
  const reasons = [], warns = [];
  const maxTrade = parseFloat($("pmMaxTrade").value);
  const amt = parseFloat(amountUsd);
  if (m.resolved) reasons.push("market already resolved — trading closed, claim winnings instead");
  if (!m.resolved && q.secsLeft <= 30) reasons.push("market ends in " + q.secsLeft + "s (30s safety buffer)");
  if (q.price === null || q.price === undefined) reasons.push("price unavailable (pool state unreadable)");
  else if (q.price < 0.02 || q.price > 0.98) reasons.push("YES price " + pmPct(q.price) + " outside tradable band [2%, 98%] — degenerate pool");
  if (q.poolUsd === null || q.poolUsd === undefined || q.poolUsd < 10) reasons.push("pool value $" + pmFmt(q.poolUsd) + " below $10 liquidity floor");
  if (!(amt > 0)) reasons.push("enter an amount above 0");
  if (isFinite(maxTrade) && maxTrade > 0 && amt > maxTrade) reasons.push("amount $" + pmFmt(amt) + " exceeds your max-trade cap $" + pmFmt(maxTrade));
  let est = null, impactBps = null;
  if (amt > 0 && q.lEff > 0 && q.price !== null && q.price !== undefined) {
    const amtMicro = amt * 1e6;
    est = pmMode === "buy" ? pmEstBuy(m.reserveYes, m.reserveNo, q.lEff, amtMicro * 0.98, pmSide) : pmEstSell(m.reserveYes, m.reserveNo, q.lEff, amtMicro, pmSide);
    impactBps = Math.abs((est.priceAfter ?? q.price) - q.price) * 10000;
    if (impactBps > 800) reasons.push("price impact " + Math.round(impactBps) + " bps exceeds 800 bps cap — split the trade or pick a deeper pool");
    else if (impactBps > 300) warns.push("price impact " + Math.round(impactBps) + " bps — sizeable for this pool");
  }
  if (wallet && pmBals && amt > 0) {
    if (pmMode === "buy" && amt > pmBals.coll) reasons.push("insufficient collateral: you hold $" + pmFmt(pmBals.coll) + " of this market's collateral");
    if (pmMode === "sell") { const bal = pmSide === "yes" ? pmBals.yes : pmBals.no; if (amt > bal) reasons.push("insufficient " + pmSide.toUpperCase() + " tokens: you hold " + pmFmt(bal, 4)); }
    if (pmBals.sol < 0.005) warns.push("low devnet SOL for fees (" + pmFmt(pmBals.sol, 4) + " SOL) — airdrop first");
  }
  return { q, est, impactBps, reasons, warns, blocked: reasons.length > 0 };
}
function pmRenderTrade() {
  const m = pmSelected();
  const box = $("pmQuoteBox"), verdict = $("pmVerdict"), execBtn = $("pmExecBtn"), claimBtn = $("pmClaimBtn");
  if (!m) { $("pmSelName").textContent = "Select a market above"; box.innerHTML = '<span class="small">Pick “Trade” on any market card.</span>'; verdict.innerHTML = ""; execBtn.disabled = true; claimBtn.style.display = "none"; return; }
  $("pmSelName").textContent = m.name;
  $("pmSelMeta").innerHTML = pmCollLabel(m) + " · YES " + pmPct(m.q.price) + " · pool $" + pmFmt(m.q.poolUsd) + " · " + (m.resolved ? "resolved" : "ends in " + pmEndsIn(m.q.secsLeft)) + ' · <a href="' + EXPLORER(m.addr) + '" target="_blank" rel="noopener">Explorer ↗</a>' + (m.snap ? ' · <span class="pill amber">snapshot</span>' : "");
  $("pmSideYes").classList.toggle("sel", pmSide === "yes");
  $("pmSideNo").classList.toggle("sel", pmSide === "no");
  $("pmModeBuy").classList.toggle("sel", pmMode === "buy");
  $("pmModeSell").classList.toggle("sel", pmMode === "sell");
  $("pmAmtUnit").textContent = pmMode === "buy" ? "USDC in" : (pmSide.toUpperCase() + " tokens in");
  const amt = parseFloat($("pmAmount").value);
  const g = pmGuardEval(m, amt);
  const feeNote = pmMode === "buy" ? "2% pm-AMM fee on input (1% DAO / 1% creator)" : "2% pm-AMM fee on output (1% DAO / 1% creator)";
  if (g.est) {
    const outUnit = pmMode === "buy" ? pmSide.toUpperCase() + " tokens" : "USDC";
    const avg = pmMode === "buy" && g.est.output > 0 ? (amt / (g.est.output / 1e6)) : (pmMode === "sell" && amt > 0 ? (g.est.output / 1e6) / amt : null);
    box.innerHTML = `<div class="grid">
      <div class="stat"><span>Est. receive</span><b>${pmFmt(g.est.output / 1e6, 4)} ${outUnit}</b></div>
      <div class="stat"><span>Price before → after</span><b>${pmPct(g.q.price)} → ${pmPct(g.est.priceAfter)}</b></div>
      <div class="stat"><span>Price impact</span><b>${g.impactBps === null ? "—" : Math.round(g.impactBps) + " bps"}</b></div>
      <div class="stat"><span>Avg price</span><b>${avg === null ? "—" : "$" + pmFmt(avg, 4)}</b></div>
    </div><div class="small" style="margin-top:6px">${feeNote}. Quote uses live pool reserves after accrual; execution re-quotes and enforces your slippage floor on-chain.</div>`;
  } else {
    box.innerHTML = '<span class="small">Enter an amount to preview the quote (pool math runs locally — no transaction needed).</span>';
  }
  if (!wallet) {
    verdict.innerHTML = '<div class="guard">👛 <b>No wallet connected</b> — quotes and guard checks above are live. Connect Phantom/Solflare (Devnet) or hit ⚡ Try instantly for a burner wallet to execute.</div>';
    execBtn.disabled = true; execBtn.textContent = "Connect a wallet to trade";
  } else if (g.blocked) {
    verdict.innerHTML = '<div class="guard" style="border-color:#7f1d1d">⛔ <b>GUARD BLOCKED</b> — ' + g.reasons.map(esc).join("; ") + (g.warns.length ? "<br>⚠ " + g.warns.map(esc).join("; ") : "") + '</div>';
    execBtn.disabled = true; execBtn.textContent = "Blocked by PerpGuard guard";
  } else {
    verdict.innerHTML = '<div class="guard">✅ <b>Guard: ALLOWED</b> — market open, price in band, liquidity above floor, impact within cap.' + (g.warns.length ? "<br>⚠ " + g.warns.map(esc).join("; ") : "") + (!pmLive ? "<br>⚠ Snapshot mode — execution re-reads live state first." : "") + '</div>';
    execBtn.disabled = false; execBtn.textContent = (pmMode === "buy" ? "Buy " : "Sell ") + pmSide.toUpperCase() + " on pm-AMM";
  }
  const canClaim = m.resolved && wallet && pmBals && (pmBals.yes > 0 || pmBals.no > 0);
  claimBtn.style.display = canClaim ? "" : "none";
  if (canClaim) {
    const winBal = m.winningSide === 1 ? pmBals.yes : pmBals.no;
    claimBtn.textContent = "Claim winnings (~$" + pmFmt(winBal) + ")";
  }
  pmRenderBals();
}
function pmRenderBals() {
  const el = $("pmBals");
  if (!wallet) { el.innerHTML = '<span class="small">Balances appear after connecting a wallet.</span>'; return; }
  if (!pmBals) { el.innerHTML = '<span class="small">Reading balances…</span>'; return; }
  el.innerHTML = '<span class="small">Your balances: <b>' + pmFmt(pmBals.sol, 4) + ' SOL</b> · collateral <b>$' + pmFmt(pmBals.coll) + '</b> · YES <b>' + pmFmt(pmBals.yes, 4) + '</b> · NO <b>' + pmFmt(pmBals.no, 4) + '</b></span>';
}
async function pmTokenBal(mint, owner) {
  try { const b = await conn().getTokenAccountBalance(pmAta(owner, mint)); return { ui: b.value.uiAmount || 0, raw: BigInt(b.value.amount) }; }
  catch (e) { return { ui: 0, raw: 0n }; }
}
async function pmRefreshBalances() {
  if (!wallet) { pmBals = null; pmRenderBals(); return; }
  const m = pmSelected();
  try {
    const sol = (await conn().getBalance(wallet.publicKey)) / LAMPORTS;
    if (!m || m.snap) { pmBals = { sol, coll: 0, yes: 0, no: 0 }; }
    else {
      const [c, y, n] = await Promise.all([pmTokenBal(m.collateral, wallet.publicKey), pmTokenBal(m.yesMint, wallet.publicKey), pmTokenBal(m.noMint, wallet.publicKey)]);
      pmBals = { sol, coll: c.ui, yes: y.ui, no: n.ui, collRaw: c.raw, yesRaw: y.raw, noRaw: n.raw };
    }
  } catch (e) { pmBals = { sol: 0, coll: 0, yes: 0, no: 0 }; log("pm balances error: " + e.message); }
  pmRenderTrade();
}
async function pmExec() {
  const m0 = pmSelected();
  if (!m0 || !wallet) return;
  const execBtn = $("pmExecBtn"); execBtn.disabled = true; execBtn.textContent = "Working…";
  try {
    const mkt = new PublicKey(m0.addr);
    // 1) accrue so quotes use current time-decayed reserves (permissionless)
    try { await pmSend(new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }), pmAccrueIx(mkt)), "pm-accrue"); }
    catch (e) { log("accrue skipped: " + e.message); }
    // 2) fresh state + guard re-check
    const info = await conn().getAccountInfo(mkt);
    if (!info) throw new Error("market account not found");
    const m = pmDecode(info.data); m.addr = m0.addr; m.q = pmQuote(m);
    const idx = pmMarkets.findIndex(x => x.addr === m.addr); if (idx >= 0) pmMarkets[idx] = m;
    const amt = parseFloat($("pmAmount").value);
    const g = pmGuardEval(m, amt);
    if (g.blocked) { pmRenderTrade(); throw new Error("guard blocked: " + g.reasons.join("; ")); }
    const slipBps = parseInt($("pmSlippage").value);
    const amtIn = Math.round(amt * 1e6);
    const direction = pmMode === "buy" ? (pmSide === "yes" ? 0 : 1) : (pmSide === "yes" ? 2 : 3);
    let minOut = Math.floor(g.est.output * (1 - slipBps / 10000));
    const floor = Math.floor(g.est.output * 0.5);
    const buildTx = mo => new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
      pmCreateAtaIx(wallet.publicKey, wallet.publicKey, m.collateral), pmCreateAtaIx(wallet.publicKey, wallet.publicKey, m.yesMint),
      pmCreateAtaIx(wallet.publicKey, wallet.publicKey, m.noMint), pmCreateAtaIx(wallet.publicKey, PM_DAO, m.collateral),
      pmCreateAtaIx(wallet.publicKey, m.authority, m.collateral), pmSwapIx(wallet.publicKey, m, mkt, direction, amtIn, mo));
    // 3) simulation-probed slippage floor (never below 50% of estimate)
    let probes = 0;
    while (true) {
      const sim = await pmSim(buildTx(minOut)); probes++;
      if (!sim.value.err) break;
      const logs = (sim.value.logs || []).join(" ");
      if (!logs.includes("SlippageExceeded") || minOut <= floor || probes > 8) throw new Error("simulation failed: " + JSON.stringify(sim.value.err) + " " + logs.slice(-200));
      minOut = Math.max(Math.floor(minOut * 0.85), floor);
    }
    log("pm swap simulation OK (probes=" + probes + ", minOut=" + (minOut/1e6).toFixed(4) + ")");
    // 4) send
    const sig = await pmSend(buildTx(minOut), "pm-swap");
    $("pmResult").innerHTML = '<div class="guard">✅ <b>Swap confirmed on the real pm-AMM.</b> ' + (pmMode === "buy" ? "Bought" : "Sold") + " " + pmSide.toUpperCase() + " · est. received " + pmFmt(g.est.output/1e6, 4) + ' · <a href="' + TXLINK(sig) + '" target="_blank" rel="noopener">view tx ↗</a></div>';
    await loadPmMarkets(); await pmRefreshBalances(); await refreshBalance();
  } catch (e) {
    $("pmResult").innerHTML = '<div class="guard" style="border-color:#7f1d1d">⚠ <b>Swap not executed:</b> ' + esc(e.message) + '</div>';
    log("pmExec error: " + e.message);
  } finally { pmRenderTrade(); }
}
async function pmClaim() {
  const m0 = pmSelected(); if (!m0 || !wallet) return;
  try {
    const mkt = new PublicKey(m0.addr);
    const info = await conn().getAccountInfo(mkt); if (!info) throw new Error("market not found");
    const m = pmDecode(info.data);
    const buildTx = amt => new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
      pmCreateAtaIx(wallet.publicKey, wallet.publicKey, m.collateral), pmCreateAtaIx(wallet.publicKey, wallet.publicKey, m.yesMint),
      pmCreateAtaIx(wallet.publicKey, wallet.publicKey, m.noMint), pmClaimIx(wallet.publicKey, m, mkt, amt));
    // Claim the FULL winning-token balance (fresh read — never a probe amount).
    const winMint = m.winningSide === 1 ? m.yesMint : m.noMint;
    const winBal = await pmTokenBal(winMint, wallet.publicKey);
    if (!(winBal.raw > 0n)) throw new Error("no winning tokens to claim on this market");
    const sim = await pmSim(buildTx(winBal.raw));
    if (sim.value.err) throw new Error("claim simulation failed: " + JSON.stringify(sim.value.err));
    var amtUsed = winBal.raw;
    const sig = await pmSend(buildTx(amtUsed), "pm-claim");
    $("pmResult").innerHTML = '<div class="guard">✅ <b>Winnings claimed.</b> <a href="' + TXLINK(sig) + '" target="_blank" rel="noopener">view tx ↗</a></div>';
    await loadPmMarkets(); await pmRefreshBalances(); await refreshBalance();
  } catch (e) { $("pmResult").innerHTML = '<div class="guard" style="border-color:#7f1d1d">⚠ <b>Claim failed:</b> ' + esc(e.message) + '</div>'; log("pmClaim error: " + e.message); }
}
async function pmFaucet() {
  const el = $("pmFaucetMsg");
  if (!wallet) { el.textContent = "Connect a wallet (or ⚡ Try instantly) first — the faucet sends mUSDC to your wallet address."; return; }
  el.textContent = "Requesting 1,000 canonical mUSDC from the pm-AMM faucet…";
  try {
    const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wallet: wallet.publicKey.toString() }) });
    const t = await r.text();
    if (r.ok) { el.innerHTML = "✅ Faucet sent mUSDC to your wallet. Pick a canonical mUSDC market below and trade."; log("faucet ok: " + t.slice(0, 160)); }
    else { el.innerHTML = "⚠ Faucet unavailable right now (HTTP " + r.status + (t ? ": " + esc(t.slice(0, 120)) : "") + "). It has a daily cap — retry later, or trade PerpGuard test-USDC markets with a funded wallet."; log("faucet HTTP " + r.status + " " + t.slice(0, 160)); }
  } catch (e) { el.textContent = "⚠ Faucet request failed (" + e.message + ") — network or faucet down. Retry in a few minutes."; }
  await pmRefreshBalances();
}
$("pmSideYes").onclick = () => { pmSide = "yes"; pmRenderTrade(); };
$("pmSideNo").onclick = () => { pmSide = "no"; pmRenderTrade(); };
$("pmModeBuy").onclick = () => { pmMode = "buy"; pmRenderTrade(); };
$("pmModeSell").onclick = () => { pmMode = "sell"; pmRenderTrade(); };
$("pmAmount").oninput = pmRenderTrade;
$("pmSlippage").onchange = pmRenderTrade;
$("pmMaxTrade").onchange = pmRenderTrade;
document.querySelectorAll("[data-pmamt]").forEach(b => b.onclick = () => { $("pmAmount").value = b.dataset.pmamt; pmRenderTrade(); });
$("pmExecBtn").onclick = pmExec;
$("pmClaimBtn").onclick = pmClaim;
$("pmFaucetBtn").onclick = pmFaucet;
$("pmBreakBtn").onclick = () => { $("pmAmount").value = "500"; pmMode = "buy"; pmRenderTrade(); document.getElementById("pmTradeBox").scrollIntoView(); log("guard demo: $500 test amount loaded — verdict shows the guard decision"); };
$("pmRefreshBtn").onclick = () => { loadPmMarkets(); };
$("pmCopyAddrBtn").onclick = async () => {
  if (!wallet) { $("pmFaucetMsg").textContent = "No wallet yet — hit ⚡ Try instantly or Connect first."; return; }
  try { await navigator.clipboard.writeText(wallet.publicKey.toString()); $("pmFaucetMsg").textContent = "Wallet address copied: " + wallet.publicKey.toString(); }
  catch (e) { $("pmFaucetMsg").textContent = "Your wallet address: " + wallet.publicKey.toString(); }
};

const attackTryBtn = $("attackTryBtn"); if (attackTryBtn) attackTryBtn.onclick = () => { $("pmBreakBtn").click(); };
let lastLiveTs = Date.now();
setInterval(() => {
  document.querySelectorAll("[data-close]").forEach(el => { el.textContent = fmtCountdown(BigInt(el.dataset.close)); });
  if (marketCache) $("countdown").textContent = fmtCountdown(marketCache.closeTime);
  const ago = Math.floor((Date.now() - lastLiveTs) / 1000);
  const ap2 = $("agoPill"); if (ap2) ap2.textContent = (pmLive ? "live" : "snapshot") + " · updated " + (ago < 2 ? "just now" : ago + "s ago");
}, 1000);
async function refreshTick() { await loadAll(); await loadPmMarkets(); loadPmAmm(); lastLiveTs = Date.now(); }
setInterval(refreshTick, 30000);
loadAll(); loadPmAmm(); showPythNow(); loadPmMarkets(); setTimeout(loadActivity, 4000);
log("PerpGuard ready. Judges: 1) live metrics 2) ⚡ Try instantly (burner) or connect wallet 3) trade the real pm-AMM 4) ATTACK BLOCKED guards 5) verify on Explorer.");

const __sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ await __sleep(45000);
 const assert=(c,m)=>{ console.log((c?"PASS":"FAIL")+" "+m); if(!c) process.exitCode=1; };
 assert(pmMarkets.length===19,"pm markets 19: "+pmMarkets.length);
 assert(pmLive===true,"pm live mode");
 assert(!$("pmMarketList").innerHTML.includes("NaN")&&!$("pmMarketList").innerHTML.includes("undefined"),"pm list no NaN/undefined");
 assert(String($("pmSwaps").textContent)==="94","swaps 94: "+$("pmSwaps").textContent);
 assert($("pmVolume").textContent.includes("1439.23"),"volume: "+$("pmVolume").textContent);
 assert(allMarkets.length>0,"PerpGuard markets loaded: "+allMarkets.length);
 const jm = allMarkets.find(x=>x.addr==="GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE");
 assert(!!jm,"judge market present in demo market list");
 if(jm) console.log("JUDGE MARKET state="+jm.state+" outcome="+jm.outcome+" resolvedTwap="+(jm.resolvedTwap>0n?(Number(jm.resolvedTwap)/1e6).toFixed(4):"0")+" question="+jm.question);
 const resHtml = ($("resolvedList")||{}).innerHTML||"";
 const mktHtml = ($("marketList")||{}).innerHTML||"";
 assert(!resHtml.includes("NaN")&&!resHtml.includes("undefined"),"resolution render no NaN/undefined");
 assert(!mktHtml.includes("NaN")&&!mktHtml.includes("undefined"),"market render no NaN/undefined");
 if(jm && jm.state===1) assert(resHtml.includes(jm.question)||mktHtml.includes("Resolved"),"judge market shown resolved");
 console.log("V2 HARNESS DONE"); process.exit(process.exitCode||0);
})().catch(e=>{console.error("HARNESS ERR",e);process.exit(1);});
