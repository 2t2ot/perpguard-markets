const { PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs");
const fs = require("fs");
(async()=>{
  const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
  const client = PmAmmClient.readOnly(L.conn, L.PROGRAM_ID, mint);
  const s = JSON.parse(fs.readFileSync("state.json","utf8"));
  const m = await client.fetchMarket(new PublicKey(s.markets.S1.pda));
  console.log("S1 resolved:", m.resolved, "winningSide:", m.winningSide);
})().catch(e=>console.error(e.message));
