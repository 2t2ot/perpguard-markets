const { PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs");
const fs = require("fs");
(async()=>{
  const payer = L.loadKp("../deploy-keypair.json");
  const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
  const client = PmAmmClient.readOnly(L.conn, L.PROGRAM_ID, mint);
  for (const pdaStr of ["AKVfUiSN2MmMLJ7EXdrgtzNEZ8NM4ru3CBfWnJJEkymn","FFjR6KAz8DKB9wkMUxeN6VQBiAcyP5K6hZWinSKXcKfE"]){
    const pda = new PublicKey(pdaStr);
    const m = await client.fetchMarket(pda);
    const yesMint = client.yesMint(pda), noMint = client.noMint(pda);
    const yb = await L.tokenBal(yesMint, payer.publicKey), nb = await L.tokenBal(noMint, payer.publicKey);
    const lp = await client.fetchLpPosition(pda, payer.publicKey);
    console.log(pdaStr.slice(0,8), "reserveYes:", m.reserveYes.toString(), "reserveNo:", m.reserveNo.toString(), "| payer YES:", yb.ui, "NO:", nb.ui, "| LP:", lp? "yes":"none");
  }
})().catch(e=>console.error("ERR",e.message));
