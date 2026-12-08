// Harness mirroring the browser pm-AMM code (hand-rolled decode/quote/ix, web3.js only).
const { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, ComputeBudgetProgram } = require("@solana/web3.js");
const fs = require("fs");
const L = require("./lib.cjs");
const conn = L.conn;
const PM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROG = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
const TEST_USDC = "3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR";
const CANON = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
const OUR = ["4FCqWBQBNmJbnqJR71efqvQM1f93DQLShP1J1Uyac3Qe", "B7gBLEErM9YGPNBYrYw6daATRmLwxw6pptZFpxjpafnQ", "AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau", "C4S1zUyPkuCcQ89toHq6YQRdWyS6LWkKfQzfESLLe1tj", "EMf1ADeHjjjzgWvDsFEi7ehcrU2fwLXpiDtwyxst3X7E", "BX2Zv56Pe9LKvV8L9NZRZ8HjQ76xXAxB5eBZytsujNjT", "A5UXEsuysxALCnrK1BBwimHJb98dVE2dbMWuQKoXr6pe", "4sq2SuQjFw5bcMCQaPYHv12pLg7bPw7XQmCozxpjiGLj", "EFehWqYoCPzsjw3PXDGqCnKHhAfYkrbY3Nc2atAwZthW", "3Kbv9nbsYnL2r87RWf1Q64jmkqxTYLkj44CgULzcNDqf", "ShWe2s5yCZbDiLxXXhMtJzaJhtW55hH6P3R8PhgTcm2", "GZ8jDAW2oAeeC2j5ShpegERLPskPoCyhdbTZW4QFy1xt", "FsqaKsuFsTrFbev2C7JnxE87t9N4jmTpUYArGSSctj6p", "E3MyauQH7PXCV7GUSNae69u6YrHxb7qb5vsKNuxTrViM", "FyFrJCqZp5r61UD8oEUzuHupED4iRPEBgwcPQ7ucigzp", "EUiY9MPgteHzxWAzzvvuuC4qSyZP741Yk9Pq6gYp1fys", "5Sw7XnRJxyCWm5Nq1FK23fbvqMbeAHZPF2PehSampXKS", "HPZmrFtrMNWi1MnJifMPq5dM8LmMa1iE1S7iqEMMqwW", "wUkZcgPU2ENv6zrf4ECFjPEJaTUjNRhaNPqUhbeMV1N"];

// ---- math ported from @pm-amm/sdk/math ----
function i80f48(raw){ const bn=BigInt(raw.toString()); const S=1n<<48n; return Number(bn/S)+Number(bn%S)/2**48; }
function phi(z){ return Math.exp(-z*z/2)/Math.sqrt(2*Math.PI); }
function Phi(z){ if(z<-8)return 0; if(z>8)return 1; const a1=0.254829592,a2=-0.284496736,a3=1.421413741,a4=-1.453152027,a5=1.061405429,p=0.3275911; const s=z<0?-1:1; const x=Math.abs(z)/Math.SQRT2; const t=1/(1+p*x); const erf=1-(((((a5*t+a4)*t+a3)*t+a2)*t+a1)*t*Math.exp(-x*x)); return 0.5*(1+s*erf); }
function phiInv(p){ if(p<=1e-4)return -3.7; if(p>=0.9999)return 3.7; if(p===0.5)return 0; const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239]; const b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572]; const q=p-0.5,r=q*q; return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1); }
function priceFromReserves(x,y,l){ return Phi((y-x)/l); }
function poolValue(p,l){ return l*phi(phiInv(p)); }
function findXFromY(yT,l){ let lo=-6,hi=6; for(let i=0;i<40;i++){ const m=(lo+hi)/2; const ym=l*(m*Phi(m)+phi(m)); if(ym<yT)lo=m; else hi=m; } const u=(lo+hi)/2; return l*(u*Phi(u)+phi(u)-u); }
function findYFromX(xT,l){ let lo=-6,hi=6; for(let i=0;i<40;i++){ const m=(lo+hi)/2; const xm=l*(m*Phi(m)+phi(m)-m); if(xm>xT)lo=m; else hi=m; } const u=(lo+hi)/2; return l*(u*Phi(u)+phi(u)); }
function estimateBuy(x,y,l,amtIn,side){ if(l<=0||amtIn<=0)return{output:0,priceAfter:0.5}; const pb=priceFromReserves(x,y,l); if(side==="yes"){ const yN=y+amtIn,xN=findXFromY(yN,l); return{output:Math.max(0,amtIn+(x-xN)),priceAfter:priceFromReserves(xN,yN,l)}; } const xN=x+amtIn,yN=findYFromX(xN,l); return{output:Math.max(0,amtIn+(y-yN)),priceAfter:priceFromReserves(xN,yN,l)}; }
function estimateSell(x,y,l,amtTokens,side){ // solve u: findYFromX(x+a-u)=y-u (yes) ; symmetric for no
  if(l<=0||amtTokens<=0)return{output:0,priceAfter:priceFromReserves(x,y,l)};
  let lo=0,hi=amtTokens;
  for(let i=0;i<50;i++){ const u=(lo+hi)/2; let lhs,rhs;
    if(side==="yes"){ lhs=findYFromX(x+amtTokens-u,l); rhs=y-u; if(lhs>rhs)hi=u; else lo=u; }
    else { lhs=findXFromY(y+amtTokens-u,l); rhs=x-u; if(lhs>rhs)hi=u; else lo=u; } }
  const u=(lo+hi)/2; const pa=side==="yes"?priceFromReserves(x+amtTokens-u,y-u,l):priceFromReserves(x-u,y+amtTokens-u,l);
  return {output:u*0.98, gross:u, priceAfter:pa};
}

// ---- decode ----
function decodeMarket(data){
  const dv=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const pk=o=>new PublicKey(data.slice(o,o+32));
  const u128=o=>{ let v=0n; for(let i=15;i>=0;i--) v=(v<<8n)|BigInt(data[o+i]); return v; };
  const name=new TextDecoder().decode(data.slice(315,379)).replace(/\0.*$/s,"").trim();
  return { authority:pk(8), marketId:dv.getBigUint64(40,true), collateral:pk(48), yesMint:pk(80), noMint:pk(112), vault:pk(144),
    startTs:Number(dv.getBigInt64(176,true)), endTs:Number(dv.getBigInt64(184,true)),
    lZero:i80f48(u128(192)), reserveYes:i80f48(u128(208)), reserveNo:i80f48(u128(224)),
    lastAccrualTs:Number(dv.getBigInt64(240,true)), totalYesDist:dv.getBigUint64(280,true), totalNoDist:dv.getBigUint64(288,true),
    resolved:data[312]===1, winningSide:data[313], name, initialPriceBps:dv.getUint16(379,true), group:pk(381), size:data.length };
}
function quote(m){
  const now=Math.floor(Date.now()/1000); const secsLeft=Math.max(m.endTs-now,0);
  const lEff=m.lZero*Math.sqrt(Math.max(secsLeft,1));
  const price=priceFromReserves(m.reserveYes,m.reserveNo,lEff);
  return { now, secsLeft, lEff, price, poolUsd:poolValue(price,lEff)/1e6 };
}
function ata(owner,mint){ return PublicKey.findProgramAddressSync([owner.toBuffer(),TOKEN.toBuffer(),mint.toBuffer()],ATA_PROG)[0]; }
function createAtaIx(payer,owner,mint){ const a=ata(owner,mint); return new TransactionInstruction({ programId:ATA_PROG, keys:[{pubkey:payer,isSigner:true,isWritable:true},{pubkey:a,isSigner:false,isWritable:true},{pubkey:owner,isSigner:false,isWritable:false},{pubkey:mint,isSigner:false,isWritable:false},{pubkey:SystemProgram.programId,isSigner:false,isWritable:false},{pubkey:TOKEN,isSigner:false,isWritable:false}], data:Buffer.from([1]) }); }
const u64le=v=>{ const b=Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; };
function swapIx(signer,m,marketPda,direction,amountIn,minOut){
  const creatorAta=ata(m.authority,m.collateral);
  const creatorKey = signer.equals(m.authority) ? PM : creatorAta; // Anchor optional None = program id
  return new TransactionInstruction({ programId:PM, keys:[
    {pubkey:signer,isSigner:true,isWritable:true},{pubkey:marketPda,isSigner:false,isWritable:true},
    {pubkey:m.collateral,isSigner:false,isWritable:false},{pubkey:m.yesMint,isSigner:false,isWritable:true},
    {pubkey:m.noMint,isSigner:false,isWritable:true},{pubkey:m.vault,isSigner:false,isWritable:true},
    {pubkey:ata(signer,m.collateral),isSigner:false,isWritable:true},{pubkey:ata(signer,m.yesMint),isSigner:false,isWritable:true},
    {pubkey:ata(signer,m.noMint),isSigner:false,isWritable:true},{pubkey:ata(DAO,m.collateral),isSigner:false,isWritable:true},
    {pubkey:creatorKey,isSigner:false,isWritable:true},{pubkey:TOKEN,isSigner:false,isWritable:false}],
    data:Buffer.concat([Buffer.from([248,198,158,145,225,117,135,200]),Buffer.from([direction]),u64le(amountIn),u64le(minOut)]) });
}
function accrueIx(marketPda){ return new TransactionInstruction({ programId:PM, keys:[{pubkey:marketPda,isSigner:false,isWritable:true}], data:Buffer.from([23,76,128,149,229,247,72,228]) }); }


module.exports={decodeMarket,quote,estimateBuy,estimateSell,swapIx,accrueIx,createAtaIx,ata,PM,TOKEN,DAO,OUR};
