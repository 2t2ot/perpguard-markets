// PerpGuard burner faucet (devnet): mints PerpGuard test-USDC to a burner wallet and
// drips devnet SOL for fees. Run server-side with the creator keypair (mint authority).
//   node faucet-server.cjs   ->  POST /faucet {"wallet":"<base58>"}  -> {ok, mintSig, solSig}
const http = require("http");
const { PublicKey, SystemProgram, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const L = require("./lib.cjs");
const fs = require("fs");
const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
const authority = L.loadKp("../deploy-keypair.json"); // mint authority + SOL funder (server-side only)
const seen = new Map();
const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  if (req.method !== "POST" || req.url !== "/faucet") { res.writeHead(404); return res.end("{}"); }
  let body = ""; req.on("data", c => body += c);
  req.on("end", async () => {
    try {
      const { wallet } = JSON.parse(body);
      const owner = new PublicKey(wallet);
      const last = seen.get(wallet) || 0;
      if (Date.now() - last < 3600_000) { res.writeHead(429, {"Content-Type":"application/json"}); return res.end(JSON.stringify({error:"1 claim per wallet per hour"})); }
      seen.set(wallet, Date.now());
      const ata = await L.ensureAta(authority, mint, owner);
      const mintSig = await L.mintToPoll(authority, mint, ata, 1000_000000);
      const bal = await L.conn.getBalance(owner);
      let solSig = null;
      if (bal < 0.02 * LAMPORTS_PER_SOL) solSig = await L.sendPoll(authority, async()=>[SystemProgram.transfer({fromPubkey:authority.publicKey, toPubkey:owner, lamports:0.02*LAMPORTS_PER_SOL})], [], "faucet-sol");
      res.writeHead(200, {"Content-Type":"application/json"});
      res.end(JSON.stringify({ ok:true, amount:1000, mintSig, solSig }));
    } catch(e) { res.writeHead(400, {"Content-Type":"application/json"}); res.end(JSON.stringify({ error: e.message })); }
  });
});
server.listen(8787, () => console.log("PerpGuard burner faucet on :8787, mint", mint.toBase58()));
