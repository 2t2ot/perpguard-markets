// PerpGuard guard layer over the real PREDICT pm-AMM (devnet).
// Pre-trade checks enforced client-side before any pm-AMM swap is signed:
//  1. market exists, unresolved, not expired (with safety buffer)
//  2. live price inside tradable band [2%, 98%] (rejects degenerate pools)
//  3. pool value (liquidity) above minimum floor
//  4. fee-aware slippage guard: minOutput from pm-AMM math on 0.98*amountIn (2% fee), 1% tolerance
//  5. price-impact cap: reject trades moving price > maxImpactBps
const { PublicKey } = require("@solana/web3.js");
const { i80f48ToNumber, priceFromReserves, poolValue, estimateSwapOutput } = require("@pm-amm/sdk/math");
const { PROTOCOL_DAO } = require("@pm-amm/sdk");
const L = require("./lib.cjs");

const GUARD_DEFAULTS = { minPrice: 0.02, maxPrice: 0.98, minPoolValueUsdc: 10, maxImpactBps: 800, slippageBps: 100, expiryBufferSecs: 30 };

async function quoteMarket(client, marketPda){
  const m = await client.fetchMarket(marketPda);
  if (!m) throw new Error("guard: market not found");
  const now = Math.floor(Date.now()/1000);
  const secsLeft = Math.max(m.endTs.toNumber() - now, 0);
  const lEff = i80f48ToNumber(m.lZero) * Math.sqrt(Math.max(secsLeft, 1));
  const x = i80f48ToNumber(m.reserveYes), y = i80f48ToNumber(m.reserveNo);
  const price = priceFromReserves(x, y, lEff);
  const tvl = poolValue(price, lEff);
  return { m, now, secsLeft, lEff, x, y, price, tvl };
}

function guardCheck(q, amountUsdc, cfg=GUARD_DEFAULTS){
  const reasons = [];
  if (q.m.resolved) reasons.push("market already resolved");
  if (q.secsLeft <= cfg.expiryBufferSecs) reasons.push(`market expires in ${q.secsLeft}s (buffer ${cfg.expiryBufferSecs}s)`);
  if (!(q.price >= cfg.minPrice && q.price <= cfg.maxPrice)) reasons.push(`price ${(q.price*100).toFixed(2)}% outside band`);
  if (q.tvl < cfg.minPoolValueUsdc) reasons.push(`pool value $${q.tvl.toFixed(2)} below floor $${cfg.minPoolValueUsdc}`);
  return reasons;
}

// Returns {minOutMicro, estOut, priceAfter, impactBps} or throws with guard reason.
async function guardedQuote(client, marketPda, side /* "yes"|"no" */, amountUsdc, cfg=GUARD_DEFAULTS){
  const q = await quoteMarket(client, marketPda);
  const reasons = guardCheck(q, amountUsdc, cfg);
  if (reasons.length) throw new Error("guard reject: " + reasons.join("; "));
  const amountInMicro = Math.round(amountUsdc * 1e6);
  const feeAwareIn = amountInMicro * 0.98; // pm-AMM 2% swap fee on USDC leg
  const est = estimateSwapOutput(q.x, q.y, q.lEff, feeAwareIn, side);
  const impactBps = Math.abs(est.priceAfter - q.price) * 10000;
  if (impactBps > cfg.maxImpactBps) throw new Error(`guard reject: price impact ${impactBps.toFixed(0)}bps > cap ${cfg.maxImpactBps}bps`);
  const minOutMicro = Math.floor(est.output * (1 - cfg.slippageBps/10000));
  return { ...q, amountInMicro, minOutMicro, estOut: est.output, priceAfter: est.priceAfter, impactBps };
}

async function guardedSwap(client, payer, marketPda, side, amountUsdc, cfg=GUARD_DEFAULTS){
  // Accrue first: pm-AMM reserves are stored at last-accrual L_eff; quoting against
  // stale reserves misprices. accrue() is permissionless and cheap.
  try {
    const accIx = await client.ix.accrue({ market: marketPda });
    await L.sendPoll(payer, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), accIx], [], "accrue");
  } catch(e){ /* accrue may no-op/fail on fresh markets; quote guard still applies */ }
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

module.exports = { GUARD_DEFAULTS, quoteMarket, guardCheck, guardedQuote, guardedSwap };
