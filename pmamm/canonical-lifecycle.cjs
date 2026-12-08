// Canonical mUSDC lifecycle: create -> LP -> swap x3 -> resolve -> claim, on the REAL
// pm-AMM with canonical collateral 3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ.
// Requires creator wallet funded via canonical faucet (1000 mUSDC).
const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs"); const G = require("./guard.cjs");
const fs = require("fs");
const state = JSON.parse(fs.readFileSync("state.json","utf8"));
function save(){ fs.writeFileSync("state.json", JSON.stringify(state,null,2)); }
function record(a){ state.actions.push({ts:new Date().toISOString(), canonical:true, ...a}); save(); }
const creator = L.loadKp("../deploy-keypair.json");
const client = PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(creator), {commitment:"confirmed"}), L.PROGRAM_ID, L.CANONICAL_MUSDC);
(async()=>{
  const bal = await L.tokenBal(L.CANONICAL_MUSDC, creator.publicKey);
  console.log("creator canonical mUSDC:", bal.ui);
  if (bal.ui < 300) throw new Error("insufficient canonical mUSDC: "+bal.ui);
  const marketId = Math.floor(Math.random()*1e12);
  const endTs = Math.floor(Date.now()/1000)+900;
  const pda = client.marketPda(marketId);
  const initIx = await client.ix.initializeMarket({ authority: creator.publicKey, marketId, endTs, name:"SOL above $60 in 15m? PerpGuard canon", initialPriceBps: 5000 });
  const sig1 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), initIx], [], "canon-init");
  record({type:"create-market", key:"C1", market:pda.toBase58(), marketId, name:"SOL above $60 in 15m? PerpGuard canon", endTs, sig:sig1});
  const depIx = await client.ix.depositLiquidity({ signer: creator.publicKey, market: pda, amount: 150_000000 });
  const sig2 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), depIx], [], "canon-deposit");
  record({type:"lp-deposit", key:"C1", market:pda.toBase58(), wallet:creator.publicKey.toBase58(), sig:sig2, amountUsdc:150});
  state.markets.C1={pda:pda.toBase58(), marketId, name:"SOL above $60 in 15m? PerpGuard canon", endTs, depositUsdc:150, canonical:true}; save();
  const r1 = await G.guardedSwap(client, creator, pda, "yes", 20);
  record({type:"swap", key:"C1", market:pda.toBase58(), wallet:creator.publicKey.toBase58(), side:"yes", amountUsdc:20, sig:r1.sig, priceBefore:r1.priceBefore, priceAfter:r1.priceAfter});
  const r2 = await G.guardedSwap(client, creator, pda, "no", 12);
  record({type:"swap", key:"C1", market:pda.toBase58(), wallet:creator.publicKey.toBase58(), side:"no", amountUsdc:12, sig:r2.sig, priceBefore:r2.priceBefore, priceAfter:r2.priceAfter});
  const waitMs = (endTs - Math.floor(Date.now()/1000) + 10)*1000;
  console.log("waiting expiry", Math.round(waitMs/1000)+"s"); await L.sleep(waitMs);
  const resp = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd");
  const price = (await resp.json()).solana.usd;
  const side = price > 60 ? "yes" : "no";
  console.log("SOL spot", price, "->", side);
  const resIx = await client.ix.resolveMarket({ signer: creator.publicKey, market: pda, side });
  const sig3 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), resIx], [], "canon-resolve");
  record({type:"resolve", key:"C1", market:pda.toBase58(), side, sig:sig3, oracle:{asset:"SOL", strike:60, dir:"above", twap:price, samples:[price]}});
  state.markets.C1.resolvedSide=side; save();
  const cix = await client.ix.claimWinnings({ signer: creator.publicKey, market: pda });
  const sig4 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), cix], [], "canon-claim");
  record({type:"claim-winnings", key:"C1", market:pda.toBase58(), wallet:creator.publicKey.toBase58(), sig:sig4});
  console.log("CANONICAL LIFECYCLE DONE", pda.toBase58());
})().catch(e=>{ console.error("ERR", e.message); if(e.logs) console.error(e.logs.slice(-5).join("\n")); process.exit(1); });
