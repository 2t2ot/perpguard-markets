// PerpGuard x pm-AMM metrics: OUR activity vs EXTERNAL activity, fees from on-chain deltas.
// Re-runnable anytime (coordinator: node metrics.cjs  -> refreshes TRACTION.md numbers).
const { PublicKey } = require("@solana/web3.js");
const L = require("./lib.cjs");
const { Connection } = require("@solana/web3.js");
L.conn = new Connection("https://devnet.rpcpool.com", "confirmed");
const fs = require("fs");
const DAO = "4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph";
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
const mint = JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint;
const ours = new Set(Object.values(state.wallets));
const sleep = L.sleep;

async function txInfo(sig){
  for (let i=0;i<5;i++){
    const tx = await L.conn.getTransaction(sig, {maxSupportedTransactionVersion:0, commitment:"confirmed"});
    if (tx) return tx;
    await sleep(3000);
  }
  return null;
}
function tokenDelta(tx, mintStr, ownerStr){
  // Sum across ALL token accounts of (mint, owner) — find-first undercounts when an owner has >1 ATA.
  let d = 0n;
  for (const b of tx.meta.preTokenBalances||[]) if (b.mint===mintStr && b.owner===ownerStr) d -= BigInt(b.uiTokenAmount.amount);
  for (const b of tx.meta.postTokenBalances||[]) if (b.mint===mintStr && b.owner===ownerStr) d += BigInt(b.uiTokenAmount.amount);
  return Number(d)/1e6;
}

(async()=>{
  const swaps = state.actions.filter(a=>a.type==="swap"||a.type==="swap-sell");
  let volume=0, daoFees=0, creatorFees=0, verified=0;
  const creator = state.wallets.creator;
  for (const s of swaps){
    await sleep(250);
    const tx = await txInfo(s.sig);
    if (!tx || tx.meta.err) { console.log("UNVERIFIED", s.sig); continue; }
    verified++;
    if (s.type==="swap") volume += s.amountUsdc;
    else volume += Math.abs(tokenDelta(tx, mint, s.wallet)) + Math.max(tokenDelta(tx, mint, DAO),0) + Math.max(tokenDelta(tx, mint, creator),0); // sell gross = net received + 2% fee (matches buy gross definition)
    daoFees += Math.max(tokenDelta(tx, mint, DAO), 0);
    // creator fee: creator collateral delta on swaps where creator is not the trader
    if (s.wallet !== creator) creatorFees += Math.max(tokenDelta(tx, mint, creator), 0);
  }
  const counts = {};
  for (const a of state.actions) counts[a.type]=(counts[a.type]||0)+1;
  // External activity: signatures touching our markets from wallets not in our set
  const marketPdas = [...new Set(Object.values(state.markets).map(m=>m.pda))];
  let extTxs=0; const extWallets=new Set(); let extVolume=0;
  for (const pda of marketPdas){
    const sigs = await L.conn.getSignaturesForAddress(new PublicKey(pda), {limit:200});
    for (const s of sigs){
      await sleep(250);
      const tx = await txInfo(s.signature);
      if (!tx || tx.meta.err) continue;
      const signers = tx.transaction.message.staticAccountKeys.slice(0, tx.transaction.message.header.numRequiredSignatures).map(k=>k.toBase58());
      const ext = signers.filter(k=>!ours.has(k));
      if (ext.length){ extTxs++; ext.forEach(k=>extWallets.add(k)); for (const k of ext) extVolume += Math.abs(Math.min(tokenDelta(tx, mint, k),0)); }
    }
  }
  const out = { generatedAt: new Date().toISOString(), mint, program: L.PROGRAM_ID.toBase58(),
    ourWallets: [...ours], counts, marketsCreated: counts['create-market'] || Object.keys(state.markets).filter(k => !k.includes('orphan')).length,
    swapsVerified: verified, swapVolumeUsdc: Math.round(volume*100)/100,
    daoFeesUsdc: Math.round(daoFees*1000000)/1000000, creatorFeesUsdc: Math.round(creatorFees*1000000)/1000000,
    external: { txs: extTxs, wallets: [...extWallets], volumeUsdc: Math.round(extVolume*100)/100 } };
  fs.writeFileSync("metrics.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})().catch(e=>{ console.error("ERR", e.message); process.exit(1); });
