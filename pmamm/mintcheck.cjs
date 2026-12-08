const { Connection, PublicKey } = require("@solana/web3.js");
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
(async()=>{
  const auth = new PublicKey("EftrgEw3B744jSihxjrWcX7pW7Y6WTxBJw7RhrGbU2vi");
  const info = await conn.getAccountInfo(auth);
  console.log("mint authority account:", info ? {owner: info.owner.toBase58(), lamports: info.lamports, dataLen: info.data.length, executable: info.executable} : "does not exist (off-curve PDA or unfunded key)");
  // try deriving as PDA of pm-AMM with common seeds
  const PID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
  for (const seeds of [["faucet"],["mint"],["usdc"],["mock-usdc"],["config"],["global"],["dao"],["treasury"]]) {
    const [pda] = PublicKey.findProgramAddressSync(seeds.map(s=>Buffer.from(s)), PID);
    if (pda.equals(auth)) console.log("MATCH PDA seeds:", seeds);
  }
  console.log("pda check done");
})().catch(e=>console.error("ERR",e.message));
