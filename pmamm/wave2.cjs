const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs"); const G = require("./guard.cjs");
const fs = require("fs");
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
function save(){ fs.writeFileSync("state.json", JSON.stringify(state,null,2)); }
function record(a){ state.actions.push({ts:new Date().toISOString(),...a}); save(); }
const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
function clientFor(kp){ return PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(kp), {commitment:"confirmed"}), L.PROGRAM_ID, mint); }
async function trade(key, t, side, amt){
  const dk=`w2-${key}-${t}-${side}-${amt}`;
  if (state.done[dk]) return;
  const kp=L.loadKp(`wallets/trader${t}.json`); const client=clientFor(kp);
  const pda=new PublicKey(state.markets[key].pda);
  const r=await G.guardedSwap(client, kp, pda, side, amt);
  record({type:"swap", key, market:pda.toBase58(), wallet:kp.publicKey.toBase58(), side, amountUsdc:amt, sig:r.sig, priceBefore:r.priceBefore, priceAfter:r.priceAfter, impactBps:r.impactBps, wave:2});
  state.done[dk]=true; save();
  console.log(`w2 ${key} t${t} ${side} $${amt} ${(r.priceBefore*100).toFixed(1)}->${(r.priceAfter*100).toFixed(1)}`);
}
(async()=>{
  const plan=[["L1",4,"no",28],["L1",5,"yes",17],["L1",6,"yes",33],["L2",1,"no",19],["L2",3,"yes",26],["L2",8,"yes",14],
    ["L3",2,"yes",23],["L3",5,"no",16],["L3",6,"yes",29],["L4",1,"yes",18],["L4",7,"no",24],["L4",8,"yes",12],
    ["L5",2,"no",21],["L5",4,"yes",15],["L5",8,"no",20],["L6",3,"no",17],["L6",5,"yes",22],["L6",7,"yes",13],
    ["G1",5,"yes",4],["G2",6,"yes",6],["G3",7,"yes",4],["V1",1,"no",12],["V1",2,"yes",9],["V1",8,"yes",14]];
  for (const [k,t,s,a] of plan) await trade(k,t,s,a);
  // redeemPair: trader4 bought NO on L1 in w2 and YES $8 in wave1 -> holds both
  const kp=L.loadKp("wallets/trader4.json"); const client=clientFor(kp);
  const pda=new PublicKey(state.markets.L1.pda);
  const yb=await L.tokenBal(client.yesMint(pda), kp.publicKey);
  const nb=await L.tokenBal(client.noMint(pda), kp.publicKey);
  console.log("t4 L1 YES", yb.ui, "NO", nb.ui);
  const both = yb.raw < nb.raw ? yb.raw : nb.raw;
  if (both>0n){
    const amt=Number(both>3000000n?3000000n:both);
    const ix=await client.ix.redeemPair({ signer:kp.publicKey, market:pda, amount:amt });
    const sig=await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], "redeem-L1");
    record({type:"redeem-pair", key:"L1", market:pda.toBase58(), wallet:kp.publicKey.toBase58(), amountMicro:amt, sig});
    console.log("redeemPair L1", amt, sig);
  }
  console.log("WAVE2 DONE");
})().catch(e=>{ console.error("ERR", e.message); if(e.logs) console.error(e.logs.slice(-5).join("\n")); process.exit(1); });
