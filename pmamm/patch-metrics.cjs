const fs=require("fs");
let s=fs.readFileSync("metrics.cjs","utf8");
s=s.replace(`const L = require("./lib.cjs");`, `const L = require("./lib.cjs");
const { Connection } = require("@solana/web3.js");
L.conn = new Connection("https://devnet.rpcpool.com", "confirmed");`);
s=s.replace(`  for (const s of swaps){
    const tx = await txInfo(s.sig);`, `  for (const s of swaps){
    await sleep(250);
    const tx = await txInfo(s.sig);`);
s=s.replace(`    for (const s of sigs){
      const tx = await txInfo(s.signature);`, `    for (const s of sigs){
      await sleep(250);
      const tx = await txInfo(s.signature);`);
fs.writeFileSync("metrics.cjs", s);
console.log("patched");
