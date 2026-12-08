const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs"); const G = require("./guard.cjs");
const fs = require("fs");
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
function save(){ fs.writeFileSync("state.json", JSON.stringify(state,null,2)); }
function record(a){ state.actions.push({ts:new Date().toISOString(),...a}); save(); }
const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
(async()=>{
  const kp=L.loadKp("wallets/trader4.json");
  const client=PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(kp), {commitment:"confirmed"}), L.PROGRAM_ID, mint);
  const pda=new PublicKey(state.markets.L1.pda);
  const r=await G.guardedSwap(client, kp, pda, "yes", 6);
  record({type:"swap", key:"L1", market:pda.toBase58(), wallet:kp.publicKey.toBase58(), side:"yes", amountUsdc:6, sig:r.sig, priceBefore:r.priceBefore, priceAfter:r.priceAfter, impactBps:r.impactBps, wave:2});
  console.log("bought YES 6:", r.sig);
  const yb=await L.tokenBal(client.yesMint(pda), kp.publicKey);
  const nb=await L.tokenBal(client.noMint(pda), kp.publicKey);
  console.log("YES", yb.ui, "NO", nb.ui);
  const both = yb.raw < nb.raw ? yb.raw : nb.raw;
  const amt=Number(both>3000000n?3000000n:both);
  const ix=await client.ix.redeemPair({ signer:kp.publicKey, market:pda, amount:amt });
  const sig=await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], "redeem-L1");
  record({type:"redeem-pair", key:"L1", market:pda.toBase58(), wallet:kp.publicKey.toBase58(), amountMicro:amt, sig});
  console.log("redeemPair:", amt, sig);
})().catch(e=>{ console.error("ERR", e.message); if(e.logs) console.error(e.logs.slice(-5).join("\n")); process.exit(1); });
