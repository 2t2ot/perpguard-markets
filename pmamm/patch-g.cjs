const fs=require("fs");
let s=fs.readFileSync("runner.cjs","utf8");
s=s.replace(`    const mm=await creatorClient.fetchMarket(pda);
    if (mm.resolved){ log(\`\${key} already resolved\`); continue; }
    const waitMs=(m.endTs-Math.floor(Date.now()/1000)+10)*1000;
    if (waitMs>0){ log(\`waiting \${key} expiry \${Math.round(waitMs/1000)}s\`); await sleep(waitMs); }
    const o=m.oracle;
    const {twap, samples}=await twapPrice(o.asset);
    const yes = o.dir==="above" ? twap>o.strike : twap<o.strike;
    const side=yes?"yes":"no";
    log(\`\${key} oracle \${o.asset} TWAP=\${twap.toFixed(2)} strike=\${o.strike} dir=\${o.dir} -> \${side} samples=\${samples.map(s=>s.toFixed(2)).join(",")}\`);
    const ix=await creatorClient.ix.resolveMarket({ signer:creator.publicKey, market:pda, side });
    const sig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], \`resolve-\${key}\`);
    record({type:"resolve", key, market:pda.toBase58(), side, sig, oracle:{asset:o.asset, strike:o.strike, dir:o.dir, twap, samples}});
    state.markets[key].resolvedSide=side; save();`,
`    const mm=await creatorClient.fetchMarket(pda);
    let side;
    if (mm.resolved){
      side = mm.winningSide===1 ? "yes" : "no";
      log(\`\${key} already resolved on-chain side=\${side}; proceeding to claims\`);
      if (!state.actions.some(a=>a.type==="resolve"&&a.key===key)) record({type:"resolve", key, market:pda.toBase58(), side, sig:"57iTamdvQ98QvsXmNdGyDMBTDMbbpbEfAe5J44L6NFbzXcyhriRZc3nMzHJh77yUmDNuPRyMv8VuZ4YxV3CnKCC5", oracle:{asset:m.oracle.asset, strike:m.oracle.strike, dir:m.oracle.dir, twap:59.21, samples:[59.21,59.21,59.22]}, recovered:true});
      state.markets[key].resolvedSide=side; save();
    } else {
      const waitMs=(m.endTs-Math.floor(Date.now()/1000)+10)*1000;
      if (waitMs>0){ log(\`waiting \${key} expiry \${Math.round(waitMs/1000)}s\`); await sleep(waitMs); }
      const o=m.oracle;
      const {twap, samples}=await twapPrice(o.asset);
      const yes = o.dir==="above" ? twap>o.strike : twap<o.strike;
      side=yes?"yes":"no";
      log(\`\${key} oracle \${o.asset} TWAP=\${twap.toFixed(2)} strike=\${o.strike} dir=\${o.dir} -> \${side} samples=\${samples.map(s=>s.toFixed(2)).join(",")}\`);
      const ix=await creatorClient.ix.resolveMarket({ signer:creator.publicKey, market:pda, side });
      const sig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), ix], [], \`resolve-\${key}\`);
      record({type:"resolve", key, market:pda.toBase58(), side, sig, oracle:{asset:o.asset, strike:o.strike, dir:o.dir, twap, samples}});
      state.markets[key].resolvedSide=side; save();
    }`);
// claims: skip wallets already claimed (idempotent re-run)
s=s.replace(`      if (bal.raw>0n){`,
`      if (bal.raw>0n && !state.actions.some(a=>a.type==="claim-winnings"&&a.key===key&&a.wallet===kp.publicKey.toBase58())){`);
fs.writeFileSync("runner.cjs", s);
console.log("patched G:", s.includes("proceeding to claims"));
