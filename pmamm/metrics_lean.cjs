// Lean final metrics: batched swap verification + external scan over market sigs not in our recorded set.
const { PublicKey } = require("@solana/web3.js");
const L = require("./lib.cjs");
const { Connection } = require("@solana/web3.js");
L.conn = new Connection(process.env.RPC || "https://devnet.rpcpool.com", "confirmed");
const fs = require("fs");
const DAO = "4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph";
const state = JSON.parse(fs.readFileSync("state.json", "utf8"));
const mint = JSON.parse(fs.readFileSync("custom-mint.json", "utf8")).mint;
const ours = new Set(Object.values(state.wallets));
function tokenDelta(tx, mintStr, ownerStr) {
  // Sum across ALL token accounts of (mint, owner) — find-first undercounts when an owner has >1 ATA.
  let d = 0n;
  for (const b of tx.meta.preTokenBalances || []) if (b.mint === mintStr && b.owner === ownerStr) d -= BigInt(b.uiTokenAmount.amount);
  for (const b of tx.meta.postTokenBalances || []) if (b.mint === mintStr && b.owner === ownerStr) d += BigInt(b.uiTokenAmount.amount);
  return Number(d) / 1e6;
}
async function batchTxs(sigs) {
  const out = new Map();
  for (let i = 0; i < sigs.length; i += 5) {
    const chunk = sigs.slice(i, i + 5);
    let txs = null;
    for (let attempt = 0; attempt < 14; attempt++) {
      try { txs = await L.conn.getTransactions(chunk, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }); break; }
      catch (e) { console.log("retry", attempt, e.message.slice(0, 60)); await L.sleep(3000 + attempt * 3000); }
    }
    if (!txs) throw new Error("batch failed at " + i);
    chunk.forEach((s, j) => out.set(s, txs[j]));
    console.log(`batch ${i + chunk.length}/${sigs.length}`);
    await L.sleep(1600);
  }
  return out;
}
(async () => {
  const swaps = state.actions.filter(a => a.type === "swap" || a.type === "swap-sell");
  const txMap = await batchTxs(swaps.map(s => s.sig));
  let volume = 0, daoFees = 0, creatorFees = 0, verified = 0;
  const creator = state.wallets.creator;
  for (const s of swaps) {
    let tx = txMap.get(s.sig);
    if (s.type === "swap-sell") { // sells: individual fetch (batch alignment guard) + debug
      tx = await L.conn.getTransaction(s.sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
      console.log("SELL", s.sig.slice(0,12), "walletD", tokenDelta(tx, mint, s.wallet), "DAO", tokenDelta(tx, mint, DAO), "creator", tokenDelta(tx, mint, creator));
    }
    if (!tx || tx.meta.err) { console.log("UNVERIFIED", s.sig); continue; }
    verified++;
    if (s.type === "swap") volume += s.amountUsdc; else volume += Math.abs(tokenDelta(tx, mint, s.wallet)) + Math.max(tokenDelta(tx, mint, DAO),0) + Math.max(tokenDelta(tx, mint, creator),0); // sell gross
    daoFees += Math.max(tokenDelta(tx, mint, DAO), 0);
    if (s.wallet !== creator) creatorFees += Math.max(tokenDelta(tx, mint, creator), 0);
  }
  const counts = {};
  for (const a of state.actions) counts[a.type] = (counts[a.type] || 0) + 1;
  const ourSigs = new Set(state.actions.map(a => a.sig));
  const marketPdas = [...new Set(Object.values(state.markets).map(m => m.pda))];
  const cand = new Set();
  for (const pda of marketPdas) {
    const sigs = await L.conn.getSignaturesForAddress(new PublicKey(pda), { limit: 200 });
    sigs.forEach(s => { if (!ourSigs.has(s.signature)) cand.add(s.signature); });
    await L.sleep(400);
  }
  console.log("external candidates", cand.size);
  const extMap = await batchTxs([...cand]);
  let extTxs = 0; const extWallets = new Set(); let extVolume = 0;
  for (const tx of extMap.values()) {
    if (!tx || tx.meta.err) continue;
    const signers = tx.transaction.message.staticAccountKeys.slice(0, tx.transaction.message.header.numRequiredSignatures).map(k => k.toBase58());
    const ext = signers.filter(k => !ours.has(k));
    if (ext.length) { extTxs++; ext.forEach(k => extWallets.add(k)); for (const k of ext) extVolume += Math.abs(Math.min(tokenDelta(tx, mint, k), 0)); }
  }
  const out = { generatedAt: new Date().toISOString(), stateFile: "state.json", stateActions: state.actions.length, mint, program: L.PROGRAM_ID.toBase58(),
    ourWallets: [...ours], counts, marketsCreated: counts["create-market"],
    swapsVerified: verified, swapVolumeUsdc: Math.round(volume * 100) / 100,
    daoFeesUsdc: Math.round(daoFees * 1000000) / 1000000, creatorFeesUsdc: Math.round(creatorFees * 1000000) / 1000000,
    external: { txs: extTxs, wallets: [...extWallets], volumeUsdc: Math.round(extVolume * 100) / 100 } };
  fs.writeFileSync("metrics.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
