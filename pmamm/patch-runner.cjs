const fs=require("fs");
let s=fs.readFileSync("runner.cjs","utf8");
// createMarket: allow explicit endTs
s=s.replace(`async function createMarket(key, name, durationSecs, depositUsdc, initialPriceBps=5000){
  if (state.markets[key]) { log(\`market \${key} exists\`); return state.markets[key]; }
  await waitForSol(creator, 0.2);
  const marketId = Math.floor(Math.random()*1e12);
  const endTs = Math.floor(Date.now()/1000)+durationSecs;`,
`async function createMarket(key, name, durationSecs, depositUsdc, initialPriceBps=5000, explicitEndTs=null){
  if (state.markets[key]) { log(\`market \${key} exists\`); return state.markets[key]; }
  await waitForSol(creator, 0.2);
  const marketId = Math.floor(Math.random()*1e12);
  const endTs = explicitEndTs || (Math.floor(Date.now()/1000)+durationSecs);`);
// phaseE: reuse existing group, legs with exact group endTs
s=s.replace(`  await waitForSol(creator, 0.6);
  const groupId=Math.floor(Math.random()*1e12);
  const endTs=Math.floor(Date.now()/1000)+3*86400;
  const groupPda=creatorClient.groupPda(groupId);
  const gIx=await creatorClient.ix.initializeGroupMarket({ authority:creator.publicKey, groupId, endTs, name:"SOL price Dec 15 range? PerpGuard", legCount:3 });
  const gsig=await L.sendPoll(creator, async()=>[L.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}), gIx], [], "init-group");
  record({type:"create-group", group:groupPda.toBase58(), groupId, sig:gsig});
  state.group={pda:groupPda.toBase58(), groupId, endTs, legs:[]}; save();`,
`  await waitForSol(creator, 0.6);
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
  }`);
s=s.replace(`const m=await createMarket(key, legNames[i], 3*86400, 60, 3333);`,
`const m=await createMarket(key, legNames[i], 3*86400, 60, 3333, endTs);`);
// skip attach if already attached (legs list)
s=s.replace(`    const aIx=await creatorClient.ix.attachLegToGroup({ authority:creator.publicKey, group:groupPda, market:new PublicKey(m.pda), legIndex:i });`,
`    if (state.group.legs.includes(m.pda)) continue;
    const aIx=await creatorClient.ix.attachLegToGroup({ authority:creator.publicKey, group:groupPda, market:new PublicKey(m.pda), legIndex:i });`);
fs.writeFileSync("runner.cjs", s);
console.log("patched:", s.includes("explicitEndTs"), s.includes("reusing group"));
