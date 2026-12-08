const {PublicKey,Transaction,ComputeBudgetProgram}=require("@solana/web3.js");
const L=require("./lib.cjs"); const H=require("./browser-harness-lib.cjs");
const conn=L.conn;
(async()=>{
  const kp=L.loadKp("wallets/trader2.json");
  const mktPda=new PublicKey("C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj");
  let info=await conn.getAccountInfo(mktPda); let m=H.decodeMarket(info.data); let q=H.quote(m);
  const sellEst=H.estimateSell(m.reserveYes,m.reserveNo,q.lEff,1e6,"yes");
  console.log("sell est 1 YES -> $"+(sellEst.output/1e6).toFixed(4),"gross $"+(sellEst.gross/1e6).toFixed(4),"priceAfter",(sellEst.priceAfter*100).toFixed(2)+"%");
  const before=await L.tokenBal(m.collateral,kp.publicKey);
  const minOut=Math.floor(sellEst.output*0.99);
  const sig=await L.sendPoll(kp,async()=>[ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),H.swapIx(kp.publicKey,m,mktPda,2,1000000,minOut)],[],"manual-sell");
  const after=await L.tokenBal(m.collateral,kp.publicKey);
  console.log("SELL SIG",sig,"USDC delta",(after.ui-before.ui).toFixed(4),"est",(sellEst.output/1e6).toFixed(4));
  // claim sim on resolved S1 with a holder: find trader with NO tokens on S1 (win=2 NO)
  const s1=new PublicKey("E3MyauQH7PXCV7GUSNae69u6YrHxb7qb5vsKNuxTrViM");
  const si=await conn.getAccountInfo(s1); const sm=H.decodeMarket(si.data);
  for(let t=1;t<=8;t++){ const k=L.loadKp(`wallets/trader${t}.json`); const nb=await L.tokenBal(sm.noMint,k.publicKey); const yb=await L.tokenBal(sm.yesMint,k.publicKey);
    if(nb.ui>0||yb.ui>0) console.log("S1 holder trader"+t,"YES",yb.ui,"NO",nb.ui); }
})().catch(e=>{console.error("ERR",e.message); if(e.logs)console.error(e.logs.slice(-6).join("\n")); process.exit(1);});
