const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs");
const fs = require("fs");
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
function save(){ fs.writeFileSync("state.json", JSON.stringify(state,null,2)); }
function record(a){ state.actions.push({ts:new Date().toISOString(),...a}); save(); }
const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
const creator = L.loadKp("../deploy-keypair.json");
function clientFor(kp){ return PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(kp), {commitment:"confirmed"}), L.PROGRAM_ID, mint); }
(async()=>{
  const client = clientFor(creator);
  // 1) LP residuals for S1-S3 (skipped earlier due to missing ATAs)
  for (const key of ["S1","S2","S3"]){
    if (state.actions.some(a=>a.type==="claim-lp-residuals"&&a.key===key)) continue;
    const pda = new PublicKey(state.markets[key].pda);
    await L.ensureAta(creator, client.yesMint(pda), creator.publicKey);
    await L.ensureAta(creator, client.noMint(pda), creator.publicKey);
    await L.ensureAta(creator, mint, creator.publicKey);
    const ix = await client.ix.claimLpResiduals({ signer: creator.publicKey, market: pda });
    const sig = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], `lp-residual-${key}`);
    record({type:"claim-lp-residuals", key, market:pda.toBase58(), wallet:creator.publicKey.toBase58(), sig});
    console.log("lp residuals", key, sig);
  }
  // 2) redeemPair demo: trader1 holds YES+NO on L6? find a holder with both sides on any long market
  for (const key of ["L1","L2","L3","L4","L5","L6","V1"]){
    const pda = new PublicKey(state.markets[key].pda);
    for (let t=1;t<=8;t++){
      const kp = L.loadKp(`wallets/trader${t}.json`);
      const yb = await L.tokenBal(client.yesMint(pda), kp.publicKey);
      const nb = await L.tokenBal(client.noMint(pda), kp.publicKey);
      const both = yb.raw < nb.raw ? yb.raw : nb.raw;
      if (both >= 1000000n){
        const c = clientFor(kp);
        const amt = Number(both > 5000000n ? 5000000n : both);
        const ix = await c.ix.redeemPair({ signer: kp.publicKey, market: pda, amount: amt });
        const sig = await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], `redeem-${key}`);
        record({type:"redeem-pair", key, market:pda.toBase58(), wallet:kp.publicKey.toBase58(), amountMicro:amt, sig});
        console.log("redeemPair", key, "trader"+t, amt, sig);
        console.log("FINISH DONE"); return;
      }
    }
  }
  console.log("no redeem candidate found");
})().catch(e=>{ console.error("ERR", e.message); console.error(e.stack); if(e.logs) console.error(e.logs.slice(-5).join("\n")); process.exit(1); });
