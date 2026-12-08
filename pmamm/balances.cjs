const { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { getAssociatedTokenAddressSync, getMint } = require("@solana/spl-token");
const fs = require("fs");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
function loadKp(p){ return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p,"utf8")))); }
(async()=>{
  const mint = await getMint(conn, USDC_MINT);
  console.log("mUSDC mint authority:", mint.mintAuthority?.toBase58(), "supply:", mint.supply.toString(), "decimals:", mint.decimals);
  const files = ["../deploy-keypair.json","../buffer-keypair.json","../buffer2-keypair.json","../buffer3-keypair.json","../buffer4-keypair.json","../buffer5-keypair.json","../buffer6-keypair.json","../buffer7-keypair.json","wallets/probe-wallet.json"];
  for (const f of files) {
    try {
      const kp = loadKp(f);
      const sol = await conn.getBalance(kp.publicKey);
      const ata = getAssociatedTokenAddressSync(USDC_MINT, kp.publicKey);
      let usdc = "no-ATA";
      try { const b = await conn.getTokenAccountBalance(ata); usdc = b.value.uiAmountString; } catch(e){}
      console.log(f, kp.publicKey.toBase58(), "SOL:", (sol/LAMPORTS_PER_SOL).toFixed(4), "mUSDC:", usdc);
    } catch(e){ console.log(f, "ERR", e.message.slice(0,80)); }
  }
  // try faucet with role player on probe wallet
  const probe = loadKp("wallets/probe-wallet.json");
  for (const body of [{wallet: probe.publicKey.toBase58(), role:"player"}]) {
    const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body)});
    console.log("faucet player:", r.status, (await r.text()).slice(0,200));
  }
})().catch(e=>{console.error("ERR", e.message); process.exit(1)});
