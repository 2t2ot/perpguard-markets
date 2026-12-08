const { PublicKey, Connection } = require("@solana/web3.js");
const fs = require("fs");
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
const metrics = JSON.parse(fs.readFileSync("metrics.json","utf8"));
const mint = JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint;
const DAO = "4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph";
const sleep = ms=>new Promise(r=>setTimeout(r,ms));
function tokenDelta(tx, mintStr, ownerStr){
  const pre = tx.meta.preTokenBalances||[], post = tx.meta.postTokenBalances||[];
  const find = arr => arr.find(b=>b.mint===mintStr && b.owner===ownerStr);
  const a=find(pre), b=find(post);
  return Number((b?BigInt(b.uiTokenAmount.amount):0n)-(a?BigInt(a.uiTokenAmount.amount):0n))/1e6;
}
(async()=>{
  const counted = new Set(); // sigs already in metrics: all swaps up to metrics.generatedAt
  const genTs = Date.parse(metrics.generatedAt);
  const newSwaps = state.actions.filter(a=>(a.type==="swap"||a.type==="swap-sell") && Date.parse(a.ts) > genTs);
  console.log("new swaps since metrics:", newSwaps.length);
  let vol=0, dao=0, cre=0, ver=0;
  for (const s of newSwaps){
    await sleep(600);
    let tx=null;
    for (let i=0;i<6 && !tx;i++){ try { tx = await conn.getTransaction(s.sig, {maxSupportedTransactionVersion:0, commitment:"confirmed"}); } catch(e){ await sleep(3000); } }
    if (!tx || tx.meta.err){ console.log("UNVERIFIED", s.sig); continue; }
    ver++; vol += s.amountUsdc||0;
    dao += Math.max(tokenDelta(tx, mint, DAO),0);
    if (s.wallet !== state.wallets.creator) cre += Math.max(tokenDelta(tx, mint, state.wallets.creator),0);
    console.log("ok", s.key, s.amountUsdc, "dao+", tokenDelta(tx,mint,DAO).toFixed(4));
  }
  metrics.swapsVerified += ver;
  metrics.swapVolumeUsdc = Math.round((metrics.swapVolumeUsdc+vol)*100)/100;
  metrics.daoFeesUsdc = Math.round((metrics.daoFeesUsdc+dao)*1e6)/1e6;
  metrics.creatorFeesUsdc = Math.round((metrics.creatorFeesUsdc+cre)*1e6)/1e6;
  const counts={}; for (const a of state.actions) counts[a.type]=(counts[a.type]||0)+1;
  metrics.counts = counts;
  metrics.marketsCreated = Object.keys(state.markets).filter(k=>!k.includes("orphan")).length;
  metrics.generatedAt = new Date().toISOString();
  metrics.incrementalNote = `+${ver} swaps verified incrementally; external rescan pending full metrics.cjs run`;
  fs.writeFileSync("metrics.json", JSON.stringify(metrics,null,2));
  console.log(JSON.stringify({vol:metrics.swapVolumeUsdc, dao:metrics.daoFeesUsdc, cre:metrics.creatorFeesUsdc, swaps:metrics.swapsVerified, markets:metrics.marketsCreated}));
})().catch(e=>{ console.error("ERR",e.message); process.exit(1); });
