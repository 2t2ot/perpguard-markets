const fs=require("fs");
let s=fs.readFileSync("guard.cjs","utf8");
s=s.replace(`async function guardedSwap(client, payer, marketPda, side, amountUsdc, cfg=GUARD_DEFAULTS){
  const g = await guardedQuote(client, marketPda, side, amountUsdc, cfg);`,
`async function guardedSwap(client, payer, marketPda, side, amountUsdc, cfg=GUARD_DEFAULTS){
  // Accrue first: pm-AMM reserves are stored at last-accrual L_eff; quoting against
  // stale reserves misprices. accrue() is permissionless and cheap.
  try {
    const accIx = await client.ix.accrue({ market: marketPda });
    await L.sendPoll(payer, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:400000}), accIx], [], "accrue");
  } catch(e){ /* accrue may no-op/fail on fresh markets; quote guard still applies */ }
  const g = await guardedQuote(client, marketPda, side, amountUsdc, cfg);`);
fs.writeFileSync("guard.cjs", s);
console.log("v3:", s.includes("Accrue first"));
