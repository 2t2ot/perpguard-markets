const { Connection, Keypair, PublicKey, Transaction, ComputeBudgetProgram, SystemProgram } = require("@solana/web3.js");
const spl = require("@solana/spl-token");
const fs = require("fs");
const RPC = "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const CANONICAL_MUSDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const conn = new Connection(RPC, "confirmed");
const sleep = ms => new Promise(r=>setTimeout(r,ms));
function loadKp(p){ return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p,"utf8")))); }
function saveKp(p,kp){ fs.writeFileSync(p, JSON.stringify(Array.from(kp.secretKey)), {mode:0o600}); }

async function pollConfirm(sig, timeoutMs=120000){
  const t0 = Date.now();
  while (Date.now()-t0 < timeoutMs){
    try {
      const st = await conn.getSignatureStatuses([sig], {searchTransactionHistory:true});
      const v = st.value[0];
      if (v){
        if (v.err) throw new Error("tx err: "+JSON.stringify(v.err));
        if (v.confirmationStatus==="confirmed"||v.confirmationStatus==="finalized") return v;
      }
    } catch(e){ if (String(e.message).startsWith("tx err")) throw e; }
    await sleep(2000);
  }
  throw new Error("confirm timeout "+sig);
}

// buildIxs: async () => TransactionInstruction[]  (rebuilt on retry for fresh state)
async function sendPoll(payer, buildIxs, extraSigners=[], label="tx"){
  let lastErr;
  for (let attempt=0; attempt<4; attempt++){
    try {
      const ixs = await buildIxs();
      const tx = new Transaction().add(...ixs);
      const { blockhash } = await conn.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      tx.feePayer = payer.publicKey;
      tx.sign(payer, ...extraSigners);
      const sim = await conn.simulateTransaction(tx);
      if (sim.value.err) { const e = new Error("sim err: "+JSON.stringify(sim.value.err)); e.logs = sim.value.logs||[]; e.deterministic = true; throw e; }
      const sig = await conn.sendRawTransaction(tx.serialize(), {skipPreflight:true, maxRetries:3});
      await pollConfirm(sig);
      console.log(`  [${label}] confirmed ${sig}`);
      return sig;
    } catch(e){
      lastErr = e;
      console.log(`  [${label}] attempt ${attempt+1} failed: ${String(e.message).slice(0,160)}`);
      if (e.logs) console.log("   logs:", e.logs.slice(-5).join(" | "));
      if (e.deterministic) throw e;
      await sleep(3000);
    }
  }
  throw lastErr;
}

async function ensureAta(payer, mint, owner){
  const ata = spl.getAssociatedTokenAddressSync(mint, owner, true);
  const info = await conn.getAccountInfo(ata);
  if (!info){
    await sendPoll(payer, async()=>[spl.createAssociatedTokenAccountInstruction(payer.publicKey, ata, owner, mint)], [], "createATA");
  }
  return ata;
}

async function createMintPoll(payer, mintKp, decimals=6){
  const lamports = await spl.getMinimumBalanceForRentExemptMint(conn);
  await sendPoll(payer, async()=>[
    SystemProgram.createAccount({fromPubkey:payer.publicKey, newAccountPubkey:mintKp.publicKey, space:spl.MINT_SIZE, lamports, programId:spl.TOKEN_PROGRAM_ID}),
    spl.createInitializeMintInstruction(mintKp.publicKey, decimals, payer.publicKey, null),
  ], [mintKp], "createMint");
  return mintKp.publicKey;
}

async function mintToPoll(payer, mint, destAta, amountRaw){
  return sendPoll(payer, async()=>[spl.createMintToInstruction(mint, destAta, payer.publicKey, amountRaw)], [], "mintTo");
}

async function tokenBal(mint, owner){
  const ata = spl.getAssociatedTokenAddressSync(mint, owner, true);
  try { const b = await conn.getTokenAccountBalance(ata); return {ata, ui: b.value.uiAmount||0, raw: BigInt(b.value.amount)}; }
  catch(e){ return {ata, ui:0, raw:0n}; }
}

module.exports = { conn, RPC, PROGRAM_ID, CANONICAL_MUSDC, sleep, loadKp, saveKp, pollConfirm, sendPoll, ensureAta, createMintPoll, mintToPoll, tokenBal, ComputeBudgetProgram };
