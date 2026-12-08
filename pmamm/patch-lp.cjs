const fs=require("fs");
let s=fs.readFileSync("runner.cjs","utf8");
s=s.replace(`    try {
      const rix=await creatorClient.ix.claimLpResiduals({ signer:creator.publicKey, market:pda });`,
`    try {
      await L.ensureAta(creator, creatorClient.yesMint(pda), creator.publicKey);
      await L.ensureAta(creator, creatorClient.noMint(pda), creator.publicKey);
      await L.ensureAta(creator, mint, creator.publicKey);
      const rix=await creatorClient.ix.claimLpResiduals({ signer:creator.publicKey, market:pda });`);
fs.writeFileSync("runner.cjs", s);
console.log("lp patched:", s.includes("yesMint(pda), creator"));
