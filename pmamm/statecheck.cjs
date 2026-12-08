const { PublicKey, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs");
const fs = require("fs");
(async()=>{
  const payer = L.loadKp("../deploy-keypair.json");
  const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
  console.log("SOL:", (await L.conn.getBalance(payer.publicKey))/LAMPORTS_PER_SOL, "testUSDC:", (await L.tokenBal(mint, payer.publicKey)).ui);
  const client = PmAmmClient.readOnly(L.conn, L.PROGRAM_ID, mint);
  const all = await client.fetchAllMarkets(443);
  const mine = all.filter(m=>m.account.authority.equals(payer.publicKey));
  console.log("my markets:", mine.length);
  for (const m of mine){
    const name = Buffer.from(m.account.name).toString("utf8").replace(/\0/g,"");
    console.log("-", m.publicKey.toBase58(), "id", m.account.marketId.toString(), "|", name, "| resolved", m.account.resolved, "| endTs", m.account.endTs.toString(), "| collateral", m.account.collateralMint.toBase58().slice(0,8));
    fs.appendFileSync("my-markets.jsonl", JSON.stringify({pda:m.publicKey.toBase58(), id:m.account.marketId.toString(), name, endTs:m.account.endTs.toString(), resolved:m.account.resolved})+"\n");
  }
  // airdrop attempts
  for (const url of ["https://api.devnet.solana.com","https://devnet.rpcpool.com","https://solana-devnet.g.alchemy.com/v2/demo"]){
    try {
      const r = await fetch(url, {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({jsonrpc:"2.0",id:1,method:"requestAirdrop",params:[payer.publicKey.toBase58(), 1000000000]})});
      console.log("airdrop", url.split("/")[2], r.status, (await r.text()).slice(0,160));
    } catch(e){ console.log("airdrop", url, "ERR", e.message.slice(0,80)); }
  }
})().catch(e=>console.error("ERR",e.message));
