const {PublicKey,Transaction,ComputeBudgetProgram}=require("@solana/web3.js");
const L=require("./lib.cjs"); const H=require("./browser-harness-lib.cjs"); const conn=L.conn;
(async()=>{
  const kp=L.loadKp("wallets/trader2.json");
  const mktPda=new PublicKey("C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj");
  // accrue then quote (browser flow)
  try{ await L.sendPoll(kp,async()=>[ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),H.accrueIx(mktPda)],[],"accrue"); }catch(e){ console.log("accrue",e.message.slice(0,80)); }
  const info=await conn.getAccountInfo(mktPda); const m=H.decodeMarket(info.data); const q=H.quote(m);
  const est=H.estimateSell(m.reserveYes,m.reserveNo,q.lEff,1e6,"yes");
  console.log("est out",(est.output/1e6).toFixed(4),"price",(q.price*100).toFixed(2));
  let minOut=Math.floor(est.output*0.99); const floor=Math.floor(est.output*0.5); let probes=0;
  while(true){
    const tx=new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),H.swapIx(kp.publicKey,m,mktPda,2,1000000,minOut));
    tx.recentBlockhash=(await conn.getLatestBlockhash("confirmed")).blockhash; tx.feePayer=kp.publicKey; tx.sign(kp);
    const sim=await conn.simulateTransaction(tx); probes++;
    if(!sim.value.err){ console.log("sim OK probes",probes,"minOut",(minOut/1e6).toFixed(4),"ratioToEst",(minOut/est.output).toFixed(3)); break; }
    const logs=(sim.value.logs||[]).join(" ");
    if(!logs.includes("SlippageExceeded")||minOut<=floor||probes>10){ console.log("probe stop",JSON.stringify(sim.value.err)); break; }
    minOut=Math.max(Math.floor(minOut*0.85),floor);
  }
  const before=await L.tokenBal(m.collateral,kp.publicKey);
  const sig=await L.sendPoll(kp,async()=>[ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),H.swapIx(kp.publicKey,m,mktPda,2,1000000,minOut)],[],"manual-sell");
  const after=await L.tokenBal(m.collateral,kp.publicKey);
  console.log("SELL SIG",sig,"actual USDC delta",(after.ui-before.ui).toFixed(4),"est",(est.output/1e6).toFixed(4));
  require("fs").writeFileSync("browser-sell-evidence.json",JSON.stringify({sig,estOut:est.output/1e6,actualDelta:+(after.ui-before.ui).toFixed(4),probes,minOut,ts:new Date().toISOString()},null,1));
})().catch(e=>{console.error("ERR",e.message); process.exit(1);});
