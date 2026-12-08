const { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const fs = require("fs");
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
function loadKp(p){ return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p,"utf8")))); }
(async()=>{
  const deploy = loadKp("../deploy-keypair.json");
  console.log("deploy wallet:", deploy.publicKey.toBase58());
  const bal = await conn.getBalance(deploy.publicKey);
  console.log("deploy SOL:", bal/LAMPORTS_PER_SOL);
  const client = PmAmmClient.readOnly(conn, PROGRAM_ID, USDC_MINT);
  const markets = await client.fetchAllMarkets(443);
  console.log("existing pm-AMM markets:", markets.length);
  for (const m of markets.slice(0,5)) {
    const name = Buffer.from(m.account.name).toString("utf8").replace(/\0/g,"");
    console.log(" -", m.publicKey.toBase58(), "| id", m.account.marketId.toString(), "|", name, "| resolved", m.account.resolved, "| endTs", m.account.endTs.toString());
  }
  // faucet test on a fresh wallet
  const fresh = Keypair.generate();
  console.log("fresh wallet:", fresh.publicKey.toBase58());
  const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({wallet: fresh.publicKey.toBase58()})});
  console.log("faucet status:", r.status, (await r.text()).slice(0,300));
  fs.mkdirSync("wallets",{recursive:true});
  fs.writeFileSync("wallets/probe-wallet.json", JSON.stringify(Array.from(fresh.secretKey)), {mode:0o600});
})().catch(e=>{console.error("ERR", e.message); process.exit(1)});
