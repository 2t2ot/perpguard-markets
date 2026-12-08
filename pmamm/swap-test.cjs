const { PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs");
const G = require("./guard.cjs");
const fs = require("fs");
(async()=>{
  const payer = L.loadKp("../deploy-keypair.json");
  const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
  const provider = new AnchorProvider(L.conn, new Wallet(payer), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, L.PROGRAM_ID, mint);
  const mkt = new PublicKey("FFjR6KAz8DKB9wkMUxeN6VQBiAcyP5K6hZWinSKXcKfE");
  const r = await G.guardedSwap(client, payer, mkt, "yes", 1, {...G.GUARD_DEFAULTS, maxImpactBps: 2500, expiryBufferSecs: 5, slippageBps: 800});
  console.log("guarded swap:", JSON.stringify(r));
  const yb = await L.tokenBal(client.yesMint(mkt), payer.publicKey);
  console.log("payer YES balance:", yb.ui);
  fs.writeFileSync("swap-test.json", JSON.stringify({market: mkt.toBase58(), ...r, yesBalance: yb.ui}, null, 2));
})().catch(e=>{ console.error("ERR:", e.message, JSON.stringify(e).slice(0,300)); console.error(e.stack); if(e.logs) console.error(e.logs.slice(-6).join("\n")); process.exit(1); });
