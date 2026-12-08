const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs"); const G = require("./guard.cjs");
const fs = require("fs");
(async()=>{
  const payer = L.loadKp("../deploy-keypair.json");
  const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
  const provider = new AnchorProvider(L.conn, new Wallet(payer), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, L.PROGRAM_ID, mint);
  const mkt = new PublicKey("FFjR6KAz8DKB9wkMUxeN6VQBiAcyP5K6hZWinSKXcKfE");
  const accIx = await client.ix.accrue({ market: mkt });
  const sig = await L.sendPoll(payer, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:400000}), accIx], [], "accrue");
  console.log("accrue sig:", sig);
  const g = await G.guardedQuote(client, mkt, "yes", 1, {...G.GUARD_DEFAULTS, maxImpactBps:2500, expiryBufferSecs:5, slippageBps:300});
  console.log({estOut:g.estOut, minOut:g.minOutMicro, price:g.price, priceAfter:g.priceAfter, lEff:g.lEff, x:g.x, y:g.y});
})().catch(e=>{ console.error("ERR:", e.message); if(e.logs) console.error(e.logs.slice(-5).join("\n")); });
