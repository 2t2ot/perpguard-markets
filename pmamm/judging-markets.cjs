const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs"); const G = require("./guard.cjs");
const fs = require("fs");
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
function save(){ fs.writeFileSync("state.json", JSON.stringify(state,null,2)); }
function record(a){ state.actions.push({ts:new Date().toISOString(),...a}); save(); }
const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
const creator = L.loadKp("../deploy-keypair.json");
const client = PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(creator), {commitment:"confirmed"}), L.PROGRAM_ID, mint);
async function create(key, name, deposit, bps){
  if (state.markets[key]) { console.log(key,"exists"); return; }
  const marketId = Math.floor(Math.random()*1e12);
  const endTs = Math.floor(Date.now()/1000) + 7*86400;
  const pda = client.marketPda(marketId);
  const initIx = await client.ix.initializeMarket({ authority: creator.publicKey, marketId, endTs, name, initialPriceBps: bps });
  const sig1 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), initIx], [], `init-${key}`);
  record({type:"create-market", key, market:pda.toBase58(), marketId, name, endTs, sig:sig1, judging:true});
  const depIx = await client.ix.depositLiquidity({ signer: creator.publicKey, market: pda, amount: deposit*1e6 });
  const sig2 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), depIx], [], `deposit-${key}`);
  record({type:"lp-deposit", key, market:pda.toBase58(), wallet:creator.publicKey.toBase58(), sig:sig2, amountUsdc:deposit});
  state.markets[key]={pda:pda.toBase58(), marketId, name, endTs, depositUsdc:deposit, judging:true}; save();
  console.log(key, pda.toBase58(), "endTs", endTs);
}
async function trade(key, t, side, amt){
  const dk=`jm-${key}-${t}-${side}-${amt}`; if (state.done[dk]) return;
  const kp=L.loadKp(`wallets/trader${t}.json`);
  const c=PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(kp), {commitment:"confirmed"}), L.PROGRAM_ID, mint);
  const pda=new PublicKey(state.markets[key].pda);
  const r=await G.guardedSwap(c, kp, pda, side, amt);
  record({type:"swap", key, market:pda.toBase58(), wallet:kp.publicKey.toBase58(), side, amountUsdc:amt, sig:r.sig, priceBefore:r.priceBefore, priceAfter:r.priceAfter, impactBps:r.impactBps, judging:true});
  state.done[dk]=true; save();
  console.log(`trade ${key} t${t} ${side} $${amt}`);
}
(async()=>{
  await create("J1","SOL above $100 by Dec 15? PerpGuard",250,4200);
  await create("J2","BTC above $90k by Dec 15? PerpGuard",250,4800);
  await create("J3","Will PerpGuard win PREDICT track?",200,5000);
  await trade("J1",1,"yes",20); await trade("J1",2,"no",12);
  await trade("J2",3,"yes",18); await trade("J2",4,"no",10);
  await trade("J3",5,"yes",15); await trade("J3",6,"yes",8); await trade("J3",7,"no",11);
  console.log("JUDGING MARKETS DONE");
})().catch(e=>{ console.error("ERR", e.message); if(e.logs) console.error(e.logs.slice(-5).join("\n")); process.exit(1); });
