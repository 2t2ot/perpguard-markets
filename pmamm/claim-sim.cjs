const {PublicKey,Transaction,TransactionInstruction,ComputeBudgetProgram}=require("@solana/web3.js");
const L=require("./lib.cjs"); const H=require("./browser-harness-lib.cjs"); const conn=L.conn;
const u64le=v=>{ const b=Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; };
function claimIx(signer,m,mkt,amount){ return new TransactionInstruction({ programId:H.PM, keys:[
 {pubkey:signer,isSigner:true,isWritable:true},{pubkey:mkt,isSigner:false,isWritable:false},
 {pubkey:m.collateral,isSigner:false,isWritable:false},{pubkey:m.yesMint,isSigner:false,isWritable:true},
 {pubkey:m.noMint,isSigner:false,isWritable:true},{pubkey:m.vault,isSigner:false,isWritable:true},
 {pubkey:H.ata(signer,m.yesMint),isSigner:false,isWritable:true},{pubkey:H.ata(signer,m.noMint),isSigner:false,isWritable:true},
 {pubkey:H.ata(signer,m.collateral),isSigner:false,isWritable:true},{pubkey:H.TOKEN,isSigner:false,isWritable:false}],
 data:Buffer.concat([Buffer.from([161,215,24,59,14,236,242,221]),u64le(amount)]) }); }
(async()=>{
  const s1=new PublicKey("E3MyauQH7PXCV7GUSNae69u6YrHxb7qb5vsKNuxTrViM");
  const sm=H.decodeMarket((await conn.getAccountInfo(s1)).data);
  console.log("S1 resolved",sm.resolved,"win",sm.winningSide);
  for(let t=1;t<=8;t++){ const k=L.loadKp(`wallets/trader${t}.json`); const nb=await L.tokenBal(sm.noMint,k.publicKey); const yb=await L.tokenBal(sm.yesMint,k.publicKey);
    if(nb.ui>0||yb.ui>0){ console.log("holder trader"+t,"YES",yb.ui,"NO",nb.ui);
      const tx=new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),claimIx(k.publicKey,sm,s1,1));
      tx.recentBlockhash=(await conn.getLatestBlockhash("confirmed")).blockhash; tx.feePayer=k.publicKey; tx.sign(k);
      const sim=await conn.simulateTransaction(tx); console.log("claim sim amount=1:",sim.value.err?JSON.stringify(sim.value.err):"OK",(sim.value.logs||[]).slice(-2).join(" | "));
      return; } }
  console.log("no S1 holders remain (all claimed) - sim with trader1 anyway for ix-shape check");
  const k=L.loadKp("wallets/trader1.json");
  const tx=new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),claimIx(k.publicKey,sm,s1,1));
  tx.recentBlockhash=(await conn.getLatestBlockhash("confirmed")).blockhash; tx.feePayer=k.publicKey; tx.sign(k);
  const sim=await conn.simulateTransaction(tx); console.log("claim sim (no holdings):",sim.value.err?JSON.stringify(sim.value.err):"OK",(sim.value.logs||[]).slice(-3).join(" | "));
})().catch(e=>{console.error("ERR",e.message); process.exit(1);});
