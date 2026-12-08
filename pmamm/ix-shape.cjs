const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs");
const fs = require("fs");
(async()=>{
  const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
  const kp = L.loadKp("wallets/trader1.json");
  const client = PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(kp), {commitment:"confirmed"}), L.PROGRAM_ID, mint);
  const state = JSON.parse(fs.readFileSync("state.json","utf8"));
  const mkt = new PublicKey(state.markets.J1.pda);
  const ix = await client.ix.swap({ signer: kp.publicKey, market: mkt, direction: "usdcToYes", amountIn: 1000000, minOutput: 1 });
  console.log("programId:", ix.programId.toBase58());
  console.log("data (hex):", ix.data.toString("hex"));
  ix.keys.forEach((k,i)=>console.log(i, k.pubkey.toBase58(), "signer="+k.isSigner, "writable="+k.isWritable));
  console.log("PDAs: yesMint", client.yesMint(mkt).toBase58(), "noMint", client.noMint(mkt).toBase58(), "vault", client.marketVault(mkt).toBase58());
})().catch(e=>console.error("ERR",e.message));
