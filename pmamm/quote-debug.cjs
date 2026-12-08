const { PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs"); const G = require("./guard.cjs");
const fs = require("fs");
(async()=>{
  const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
  const client = PmAmmClient.readOnly(L.conn, L.PROGRAM_ID, mint);
  const mkt = new PublicKey("FFjR6KAz8DKB9wkMUxeN6VQBiAcyP5K6hZWinSKXcKfE");
  const q = await G.quoteMarket(client, mkt);
  console.log({secsLeft:q.secsLeft, lEff:q.lEff, x:q.x, y:q.y, price:q.price, tvl:q.tvl, resolved:q.m.resolved});
  const g = await G.guardedQuote(client, mkt, "yes", 1, {...G.GUARD_DEFAULTS, maxImpactBps:2500, expiryBufferSecs:5, slippageBps:800});
  console.log({estOut:g.estOut, minOut:g.minOutMicro, priceAfter:g.priceAfter});
})().catch(e=>console.error("ERR",e.message));
