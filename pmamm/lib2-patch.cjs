// patches lib.cjs sendPoll to simulate-first (no fee burn on deterministic failures)
const fs=require("fs");
let s=fs.readFileSync("lib.cjs","utf8");
s=s.replace(`      tx.sign(payer, ...extraSigners);
      const sig = await conn.sendRawTransaction(tx.serialize(), {skipPreflight:false, maxRetries:3});`,
`      tx.sign(payer, ...extraSigners);
      const sim = await conn.simulateTransaction(tx);
      if (sim.value.err) { const e = new Error("sim err: "+JSON.stringify(sim.value.err)); e.logs = sim.value.logs||[]; e.deterministic = true; throw e; }
      const sig = await conn.sendRawTransaction(tx.serialize(), {skipPreflight:true, maxRetries:3});`);
s=s.replace(`      if (e.logs) console.log("   logs:", e.logs.slice(-5).join(" | "));
      await sleep(3000);`,
`      if (e.logs) console.log("   logs:", e.logs.slice(-5).join(" | "));
      if (e.deterministic) throw e;
      await sleep(3000);`);
fs.writeFileSync("lib.cjs", s);
console.log("lib patched:", s.includes("simulateTransaction"));
