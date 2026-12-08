const fs=require("fs");
let s=fs.readFileSync("guard.cjs","utf8");
s=s.replace(`  const direction = side === "yes" ? "usdcToYes" : "usdcToNo";`,
`  await L.ensureAta(payer, client.yesMint(marketPda), payer.publicKey);
  await L.ensureAta(payer, client.noMint(marketPda), payer.publicKey);
  await L.ensureAta(payer, client.collateralMint, payer.publicKey);
  const direction = side === "yes" ? "usdcToYes" : "usdcToNo";`);
fs.writeFileSync("guard.cjs", s);
console.log("guard patched:", s.includes("ensureAta"));
