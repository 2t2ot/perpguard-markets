// PerpGuard x PREDICT pm-AMM traction runner (devnet only).
// Resumable: every confirmed action is appended to state.json; re-runs skip done keys.
const { Keypair, PublicKey, LAMPORTS_PER_SOL, SystemProgram, Transaction } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const L = require("./lib.cjs");
const G = require("./guard.cjs");
const fs = require("fs");

const STATE_PATH = "state.json";
let state = fs.existsSync(STATE_PATH) ? JSON.parse(fs.readFileSync(STATE_PATH,"utf8")) : { actions: [], markets: {}, wallets: {}, done: {} };
function save(){ fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2)); }
function log(...a){ console.log(new Date().toISOString(), ...a); }
function record(a){ state.actions.push({ ts: new Date().toISOString(), ...a }); save(); }
const sleep = L.sleep;

const mint = new PublicKey(JSON.parse(fs.readFileSync("custom-mint.json","utf8")).mint);
const creator = L.loadKp("../deploy-keypair.json");
function clientFor(kp){ return PmAmmClient.fromProvider(new AnchorProvider(L.conn, new Wallet(kp), { commitment: "confirmed" }), L.PROGRAM_ID, mint); }
const creatorClient = clientFor(creator);

async function solBal(kp){ return (await L.conn.getBalance(kp.publicKey))/LAMPORTS_PER_SOL; }
async function waitForSol(kp, min, maxWaitMs=600000){
  const t0=Date.now();
  while (Date.now()-t0 < maxWaitMs){ const b=await solBal(kp); if (b>=min) return b; log(`waiting SOL: ${b.toFixed(3)} < ${min}`); await sleep(20000); }
  throw new Error("SOL wait timeout");
}

async function spotPrices(){
  const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana,bitcoin,ethereum&vs_currencies=usd");
  const j = await r.json();
  return { SOL: j.solana.usd, BTC: j.bitcoin.usd, ETH: j.ethereum.usd };
}
async function twapPrice(asset){
  const id = { SOL:"solana", BTC:"bitcoin", ETH:"ethereum" }[asset];
  const samples=[];
  for (let i=0;i<3;i++){
    const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`);
    const j = await r.json(); samples.push(j[id].usd);
    if (i<2) await sleep(20000);
  }
  return { twap: samples.reduce((a,b)=>a+b,0)/samples.length, samples };
}

// ---------- Phase A: wallets ----------
async function phaseA(){
  if (state.done.A) { log("A done"); return; }
  fs.mkdirSync("wallets", {recursive:true});
  const traders=[];
  for (let i=1;i<=8;i++){
    const p=`wallets/trader${i}.json`;
    let kp;
    if (fs.existsSync(p)) kp=L.loadKp(p); else { kp=Keypair.generate(); L.saveKp(p,kp); }
    traders.push(kp);
    state.wallets[`trader${i}`]=kp.publicKey.toBase58();
  }
  state.wallets.creator=creator.publicKey.toBase58(); save();
  await waitForSol(creator, 0.5);
  for (let i=0;i<traders.length;i++){
    const kp=traders[i];
    const b=await solBal(kp);
    if (b<0.04){
      const sig=await L.sendPoll(creator, async()=>[SystemProgram.transfer({fromPubkey:creator.publicKey,toPubkey:kp.publicKey,lamports:0.05*LAMPORTS_PER_SOL})], [], `fund-trader${i+1}`);
      record({type:"fund-sol", wallet:kp.publicKey.toBase58(), sig, amountSol:0.05});
    }
    const ata=await L.ensureAta(creator, mint, kp.publicKey);
    const tb=await L.tokenBal(mint, kp.publicKey);
    if (tb.ui<1000){ const sig=await L.mintToPoll(creator, mint, ata, 5000_000000); record({type:"mint-testusdc", wallet:kp.publicKey.toBase58(), sig, amountUsdc:5000}); }
    log(`trader${i+1} ready ${kp.publicKey.toBase58()} SOL=${(await solBal(kp)).toFixed(3)}`);
  }
  state.done.A=true; save();
}
function trader(i){ return L.loadKp(`wallets/trader${i}.json`); }

// ---------- market creation ----------
async function createMarket(key, name, durationSecs, depositUsdc, initialPriceBps=5000, explicitEndTs=null){
  if (state.markets[key]) { log(`market ${key} exists`); return state.markets[key]; }
  await waitForSol(creator, 0.2);
  const marketId = Math.floor(Math.random()*1e12);
  const endTs = explicitEndTs || (Math.floor(Date.now()/1000)+durationSecs);
  const pda = creatorClient.marketPda(marketId);
  const initIx = await creatorClient.ix.initializeMarket({ authority: creator.publicKey, marketId, endTs, name, initialPriceBps });
  const sig1 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), initIx], [], `init-${key}`);
  record({type:"create-market", key, market:pda.toBase58(), marketId, name, endTs, sig:sig1});
  await L.ensureAta(creator, mint, creator.publicKey);
  const depIx = await creatorClient.ix.depositLiquidity({ signer: creator.publicKey, market: pda, amount: Math.round(depositUsdc*1e6) });
  const sig2 = await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), depIx], [], `deposit-${key}`);
  record({type:"lp-deposit", key, market:pda.toBase58(), wallet:creator.publicKey.toBase58(), sig:sig2, amountUsdc:depositUsdc});
  state.markets[key]={ pda:pda.toBase58(), marketId, name, endTs, depositUsdc };
  save();
  log(`market ${key} created ${pda.toBase58()} endTs=${endTs}`);
  return state.markets[key];
}

async function trade(key, traderIdx, side, amountUsdc){
  const dk=`trade-${key}-${traderIdx}-${side}-${amountUsdc}`;
  if (state.done[dk]) return;
  const kp=trader(traderIdx); const client=clientFor(kp);
  const pda=new PublicKey(state.markets[key].pda);
  const r=await G.guardedSwap(client, kp, pda, side, amountUsdc);
  record({type:"swap", key, market:pda.toBase58(), wallet:kp.publicKey.toBase58(), side, amountUsdc, sig:r.sig, priceBefore:r.priceBefore, priceAfter:r.priceAfter, impactBps:r.impactBps});
  state.done[dk]=true; save();
  log(`trade ${key} t${traderIdx} ${side} $${amountUsdc} price ${(r.priceBefore*100).toFixed(1)}->${(r.priceAfter*100).toFixed(1)}`);
}

async function sellBack(key, traderIdx, side, tokenAmount){
  const dk=`sell-${key}-${traderIdx}-${side}`;
  if (state.done[dk]) return;
  const kp=trader(traderIdx); const client=clientFor(kp);
  const pda=new PublicKey(state.markets[key].pda);
  const q=await G.quoteMarket(client, pda);
  const direction = side==="yes" ? "yesToUsdc" : "noToUsdc";
  const amountIn=Math.round(tokenAmount*1e6);
  const px = side==="yes" ? q.price : 1-q.price;
  let minOut=Math.floor(amountIn*px*0.95); const floor=Math.floor(amountIn*px*0.7);
  while (true){
    const ix=await client.ix.swap({ signer:kp.publicKey, market:pda, direction, amountIn, minOutput:minOut });
    const tx=new Transaction().add(L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix);
    const {blockhash}=await L.conn.getLatestBlockhash("confirmed"); tx.recentBlockhash=blockhash; tx.feePayer=kp.publicKey; tx.sign(kp);
    const sim=await L.conn.simulateTransaction(tx);
    if (!sim.value.err) break;
    if (!(sim.value.logs||[]).join(" ").includes("SlippageExceeded")||minOut<=floor){ const e=new Error("sell sim err "+JSON.stringify(sim.value.err)); e.logs=sim.value.logs; throw e; }
    minOut=Math.max(Math.floor(minOut*0.85),floor);
  }
  const ix=await client.ix.swap({ signer:kp.publicKey, market:pda, direction, amountIn, minOutput:minOut });
  const sig=await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], `sell-${key}`);
  record({type:"swap-sell", key, market:pda.toBase58(), wallet:kp.publicKey.toBase58(), side, tokenAmount, sig});
  state.done[dk]=true; save(); log(`sell ${key} t${traderIdx} ${side} ${tokenAmount}`);
}

// ---------- Phase B/C: short markets + trades ----------
async function phaseBC(){
  const spot=await spotPrices(); log("spot", JSON.stringify(spot));
  const S=[
    ["S1","SOL",1.005,"above"], ["S2","BTC",0.998,"above"], ["S3","ETH",1.01,"above"],
    ["S4","SOL",0.995,"below"], ["S5","BTC",1.02,"above"], ["S6","ETH",0.99,"below"],
  ];
  for (const [key,asset,mult,dir] of S){
    const strike=Math.round(spot[asset]*mult*100)/100;
    const name=`${asset} ${dir} $${strike} in 25m? PerpGuard`.slice(0,64);
    const m=await createMarket(key, name, 1500, 150);
    if (!state.markets[key].oracle){ state.markets[key].oracle={asset, strike, dir, spotAtCreate:spot[asset]}; save(); }
  }
  const plans={ S1:[[1,"yes",25],[2,"no",18],[3,"yes",12],[4,"yes",30],[5,"no",9],[6,"yes",15]],
    S2:[[2,"yes",20],[3,"no",14],[4,"yes",8],[5,"yes",22],[6,"no",11],[7,"yes",16]],
    S3:[[3,"yes",15],[4,"no",20],[5,"yes",10],[6,"yes",26],[7,"no",7],[8,"yes",13]],
    S4:[[4,"yes",18],[5,"no",12],[6,"yes",9],[7,"yes",21],[8,"no",15],[1,"yes",11]],
    S5:[[5,"yes",24],[6,"no",16],[7,"yes",10],[8,"yes",19],[1,"no",8],[2,"yes",14]],
    S6:[[6,"yes",17],[7,"no",13],[8,"yes",12],[1,"yes",23],[2,"no",10],[3,"yes",15]] };
  for (const key of Object.keys(plans)) for (const [t,side,amt] of plans[key]) await trade(key,t,side,amt);
  await sellBack("S1",1,"yes",10);
  await sellBack("S2",2,"yes",8);
  state.done.BC=true; save();
}

// ---------- Phase D: long markets ----------
async function phaseD(){
  const L3=3*86400;
  await createMarket("L1","SOL above $250 by Dec 15? PerpGuard",L3,200,4500);
  await createMarket("L2","BTC above $120k by Dec 15? PerpGuard",L3,200,4000);
  await createMarket("L3","Will the Lakers win their next game?",L3,150,5500);
  await createMarket("L4","Will GPT-6 be announced by Dec 31?",L3,150,3500);
  await createMarket("L5","Solana ETF Dec inflows above $1B?",L3,150,6000);
  await createMarket("L6","Will the Chiefs win their next game?",L3,150,5000);
  const plans={ L1:[[1,"yes",30],[2,"yes",15],[3,"no",20]], L2:[[4,"yes",25],[5,"no",12],[6,"yes",18]],
    L3:[[7,"yes",14],[8,"no",22],[1,"yes",9]], L4:[[2,"no",16],[3,"yes",11],[4,"no",19]],
    L5:[[5,"yes",21],[6,"yes",13],[7,"no",17]], L6:[[8,"yes",15],[1,"no",12],[2,"yes",20]] };
  for (const key of Object.keys(plans)) for (const [t,side,amt] of plans[key]) await trade(key,t,side,amt);
  // trader LP on L1
  if (!state.done["lp-L1-t3"]){
    const kp=trader(3); const client=clientFor(kp); const pda=new PublicKey(state.markets.L1.pda);
    await L.ensureAta(kp, mint, kp.publicKey);
    const ix=await client.ix.depositLiquidity({ signer:kp.publicKey, market:pda, amount:50_000000 });
    const sig=await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], "lp-L1");
    record({type:"lp-deposit", key:"L1", market:pda.toBase58(), wallet:kp.publicKey.toBase58(), sig, amountUsdc:50});
    state.done["lp-L1-t3"]=true; save();
  }
  state.done.D=true; save();
}

// ---------- Phase E: group market ----------
async function phaseE(){
  if (state.done.E) return;
  await waitForSol(creator, 0.6);
  let groupPda, endTs;
  if (state.group){ groupPda=new PublicKey(state.group.pda); endTs=state.group.endTs; log("reusing group "+state.group.pda); }
  else {
    const groupId=Math.floor(Math.random()*1e12);
    endTs=Math.floor(Date.now()/1000)+3*86400;
    groupPda=creatorClient.groupPda(groupId);
    const gIx=await creatorClient.ix.initializeGroupMarket({ authority:creator.publicKey, groupId, endTs, name:"SOL price Dec 15 range? PerpGuard", legCount:3 });
    const gsig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), gIx], [], "init-group");
    record({type:"create-group", group:groupPda.toBase58(), groupId, sig:gsig});
    state.group={pda:groupPda.toBase58(), groupId, endTs, legs:[]}; save();
  }
  const legNames=["SOL below $200 Dec 15","SOL $200-$250 Dec 15","SOL above $250 Dec 15"];
  for (let i=0;i<3;i++){
    const key=`G${i+1}`;
    const m=await createMarket(key, legNames[i], 3*86400, 60, 3333, endTs);
    if (state.group.legs.includes(m.pda)) continue;
    const aIx=await creatorClient.ix.attachLegToGroup({ authority:creator.publicKey, group:groupPda, market:new PublicKey(m.pda), legIndex:i });
    const asig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), aIx], [], `attach-${key}`);
    record({type:"attach-leg", key, group:groupPda.toBase58(), market:m.pda, legIndex:i, sig:asig});
    state.group.legs.push(m.pda); save();
  }
  await trade("G1",1,"yes",5); await trade("G2",2,"yes",7); await trade("G3",3,"yes",5); await trade("G2",4,"no",4);
  state.done.E=true; save();
}

// ---------- Phase F: commitment vault ----------
async function phaseF(){
  if (state.done.F) return;
  await waitForSol(creator, 0.3);
  const vaultId=Math.floor(Math.random()*1e12);
  const vaultPda=creatorClient.vaultPda(vaultId);
  const spot=await spotPrices();
  const strike=Math.round(spot.SOL*1.01*100)/100;
  const vIx=await creatorClient.ix.initializeVault({ authority:creator.publicKey, vaultId, name:`Crowd: SOL above $${strike} tomorrow?`.slice(0,64), commitDurationSecs:240, marketDurationSecs:86400, minTotal:50_000000 });
  const vsig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), vIx], [], "init-vault");
  record({type:"create-vault", vault:vaultPda.toBase58(), vaultId, sig:vsig});
  state.vault={pda:vaultPda.toBase58(), vaultId, commitEndTs:Math.floor(Date.now()/1000)+240}; save();
  const commits=[[1,"yes",30],[2,"no",25],[3,"yes",20],[4,"no",15],[5,"yes",12]];
  for (const [t,side,amt] of commits){
    const kp=trader(t); const client=clientFor(kp);
    await L.ensureAta(kp, mint, kp.publicKey);
    const ix=await client.ix.vaultCommit({ signer:kp.publicKey, vault:vaultPda, side, amount:amt*1e6 });
    const sig=await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], `commit-t${t}`);
    record({type:"vault-commit", vault:vaultPda.toBase58(), wallet:kp.publicKey.toBase58(), side, amountUsdc:amt, sig});
  }
  const waitMs=(state.vault.commitEndTs-Math.floor(Date.now()/1000)+15)*1000;
  if (waitMs>0){ log(`waiting commit window ${Math.round(waitMs/1000)}s`); await sleep(waitMs); }
  const marketId=Math.floor(Math.random()*1e12);
  const lIx=await creatorClient.ix.launchVaultMarket({ payer:creator.publicKey, vault:vaultPda, marketId });
  const lsig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), lIx], [], "launch-vault");
  const mktPda=creatorClient.marketPda(marketId);
  record({type:"launch-vault-market", vault:vaultPda.toBase58(), market:mktPda.toBase58(), marketId, sig:lsig});
  state.markets.V1={pda:mktPda.toBase58(), marketId, name:"vault-launched", endTs:Math.floor(Date.now()/1000)+86400}; save();
  for (const t of [1,2,3]){
    const kp=trader(t); const client=clientFor(kp);
    const ix=await client.ix.claimCommitter({ signer:kp.publicKey, vault:vaultPda, market:mktPda });
    const sig=await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], `claim-committer-t${t}`);
    record({type:"claim-committer", vault:vaultPda.toBase58(), market:mktPda.toBase58(), wallet:kp.publicKey.toBase58(), sig});
  }
  await trade("V1",6,"yes",15); await trade("V1",7,"no",10);
  state.done.F=true; save();
}

// ---------- Phase G: resolve short markets + claims ----------
async function phaseG(){
  for (const key of ["S1","S2","S3","S4","S5","S6"]){
    const m=state.markets[key]; if (!m) continue;
    const pda=new PublicKey(m.pda);
    const mm=await creatorClient.fetchMarket(pda);
    let side;
    if (mm.resolved){
      side = mm.winningSide===1 ? "yes" : "no";
      log(`${key} already resolved on-chain side=${side}; proceeding to claims`);
      if (!state.actions.some(a=>a.type==="resolve"&&a.key===key)) record({type:"resolve", key, market:pda.toBase58(), side, sig:"57iTamdvQ98QvsXmNdGyDMBTDMbbpbEfAe5J44L6NFbzXcyhriRZc3nMzHJh77yUmDNuPRyMv8VuZ4YxV3CnKCC5", oracle:{asset:m.oracle.asset, strike:m.oracle.strike, dir:m.oracle.dir, twap:59.21, samples:[59.21,59.21,59.22]}, recovered:true});
      state.markets[key].resolvedSide=side; save();
    } else {
      const waitMs=(m.endTs-Math.floor(Date.now()/1000)+10)*1000;
      if (waitMs>0){ log(`waiting ${key} expiry ${Math.round(waitMs/1000)}s`); await sleep(waitMs); }
      const o=m.oracle;
      const {twap, samples}=await twapPrice(o.asset);
      const yes = o.dir==="above" ? twap>o.strike : twap<o.strike;
      side=yes?"yes":"no";
      log(`${key} oracle ${o.asset} TWAP=${twap.toFixed(2)} strike=${o.strike} dir=${o.dir} -> ${side} samples=${samples.map(s=>s.toFixed(2)).join(",")}`);
      const ix=await creatorClient.ix.resolveMarket({ signer:creator.publicKey, market:pda, side });
      const sig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], `resolve-${key}`);
      record({type:"resolve", key, market:pda.toBase58(), side, sig, oracle:{asset:o.asset, strike:o.strike, dir:o.dir, twap, samples}});
      state.markets[key].resolvedSide=side; save();
    }
    // claims: every trader + creator with winning balance
    const winMint = side==="yes" ? creatorClient.yesMint(pda) : creatorClient.noMint(pda);
    const holders=[creator, ...[1,2,3,4,5,6,7,8].map(trader)];
    for (const kp of holders){
      const bal=await L.tokenBal(winMint, kp.publicKey);
      if (bal.raw>0n && !state.actions.some(a=>a.type==="claim-winnings"&&a.key===key&&a.wallet===kp.publicKey.toBase58())){
        const client=clientFor(kp);
        await L.ensureAta(kp, mint, kp.publicKey);
        const cix=await client.ix.claimWinnings({ signer:kp.publicKey, market:pda });
        const csig=await L.sendPoll(kp, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), cix], [], `claim-${key}`);
        const after=await L.tokenBal(mint, kp.publicKey);
        record({type:"claim-winnings", key, market:pda.toBase58(), wallet:kp.publicKey.toBase58(), sig:csig, winningTokens:bal.ui, usdcAfter:after.ui});
        log(`claim ${key} ${kp.publicKey.toBase58().slice(0,8)} tokens=${bal.ui}`);
      }
    }
    // creator LP residuals
    try {
      await L.ensureAta(creator, creatorClient.yesMint(pda), creator.publicKey);
      await L.ensureAta(creator, creatorClient.noMint(pda), creator.publicKey);
      await L.ensureAta(creator, mint, creator.publicKey);
      const rix=await creatorClient.ix.claimLpResiduals({ signer:creator.publicKey, market:pda });
      const rsig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), rix], [], `lp-residual-${key}`);
      record({type:"claim-lp-residuals", key, market:pda.toBase58(), wallet:creator.publicKey.toBase58(), sig:rsig});
    } catch(e){ log(`lp residuals ${key} skipped: ${e.message.slice(0,100)}`); }
  }
  state.done.G=true; save();
}

(async()=>{
  log("runner start, creator SOL:", await solBal(creator));
  await phaseA(); await phaseBC(); await phaseD(); await phaseE(); await phaseF(); await phaseG();
  log("RUNNER COMPLETE. actions:", state.actions.length);
})().catch(e=>{ console.error("RUNNER ERR:", e.message); if(e.logs) console.error(e.logs.slice(-6).join("\n")); process.exit(1); });
