const fs=require("fs");
let s=fs.readFileSync("guard.cjs","utf8");
s=s.replace(`const { i80f48ToNumber, priceFromReserves, poolValue, estimateSwapOutput } = require("@pm-amm/sdk/math");`,
`const { i80f48ToNumber, priceFromReserves, poolValue, estimateSwapOutput } = require("@pm-amm/sdk/math");
const { PROTOCOL_DAO } = require("@pm-amm/sdk");`);
s=s.replace(`  await L.ensureAta(payer, client.collateralMint, payer.publicKey);`,
`  await L.ensureAta(payer, client.collateralMint, payer.publicKey);
  await L.ensureAta(payer, client.collateralMint, PROTOCOL_DAO);
  const mk = await client.fetchMarket(marketPda);
  if (mk) await L.ensureAta(payer, client.collateralMint, mk.authority);`);
fs.writeFileSync("guard.cjs", s);
console.log("patched:", s.includes("PROTOCOL_DAO"));
