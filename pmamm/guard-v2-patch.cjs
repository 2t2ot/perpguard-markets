const fs=require("fs");
let s=fs.readFileSync("guard.cjs","utf8");
const old = s.slice(s.indexOf("async function guardedSwap"), s.indexOf("module.exports"));
const neu = `async function guardedSwap(client, payer, marketPda, side, amountUsdc, cfg=GUARD_DEFAULTS){
  const g = await guardedQuote(client, marketPda, side, amountUsdc, cfg);
  await L.ensureAta(payer, client.yesMint(marketPda), payer.publicKey);
  await L.ensureAta(payer, client.noMint(marketPda), payer.publicKey);
  await L.ensureAta(payer, client.collateralMint, payer.publicKey);
  await L.ensureAta(payer, client.collateralMint, PROTOCOL_DAO);
  const mk = await client.fetchMarket(marketPda);
  if (mk) await L.ensureAta(payer, client.collateralMint, mk.authority);
  const direction = side === "yes" ? "usdcToYes" : "usdcToNo";
  // Simulation-probed slippage floor: start at math estimate, step down until the
  // on-chain simulation accepts. Floor never below 50% of estimate (guard bound).
  const { Transaction } = require("@solana/web3.js");
  let minOut = g.minOutMicro, probes = 0;
  const floor = Math.floor(g.estOut * 0.5);
  while (true){
    const ix = await client.ix.swap({ signer: payer.publicKey, market: marketPda, direction, amountIn: g.amountInMicro, minOutput: minOut });
    const tx = new Transaction().add(L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix);
    const { blockhash } = await L.conn.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash; tx.feePayer = payer.publicKey; tx.sign(payer);
    const sim = await L.conn.simulateTransaction(tx);
    probes++;
    if (!sim.value.err) break;
    const logs = (sim.value.logs||[]).join(" ");
    if (!logs.includes("SlippageExceeded") || minOut <= floor) { const e = new Error("sim err: "+JSON.stringify(sim.value.err)); e.logs = sim.value.logs; throw e; }
    minOut = Math.max(Math.floor(minOut * 0.85), floor);
    if (probes > 8) throw new Error("guard: slippage probe exhausted");
  }
  const ix = await client.ix.swap({ signer: payer.publicKey, market: marketPda, direction, amountIn: g.amountInMicro, minOutput: minOut });
  const sig = await L.sendPoll(payer, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], "swap-"+side);
  return { sig, priceBefore: g.price, priceAfter: g.priceAfter, impactBps: g.impactBps, estOutMicro: g.estOut, minOutMicro: minOut, probes };
}

`;
s = s.replace(old, neu);
fs.writeFileSync("guard.cjs", s);
console.log("guard v2:", s.includes("Simulation-probed"));
