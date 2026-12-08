#!/usr/bin/env python3
import pathlib, re
ROOT = pathlib.Path.home() / "workspace/hackathons/solana-perpguard"
html = (ROOT / "repo/app/index.html").read_text()
m = re.search(r'<script type="module">(.*?)</script>', html, re.S)
script = m.group(1)
script = re.sub(r'import \{[^}]*\} from "[^"]*";', '', script, count=1)
stub = '''
const __defaults={rpc:"https://api.devnet.solana.com",programId:"t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t",pmAmount:"5",pmSlippage:"100",pmMaxTrade:"25",betAmount:"0.2",feedId:"1",priceUsd:"142.50",marketId:"1",closeMins:"5",maxBet:"1",twapWindow:"120",threshold:"145",question:"SOL above $145 at close?",kind:"0",resolveMode:"0",above:"1",betSide:"1",attestedOutcome:"1",direction:"1",leverage:"2",margin:"0.3",seedAmount:"2",walletAddr:"",walletBal:"",marketAddr:"",feedAddr:"",myBetId:"",myPosId:""};
function __el(id){ const e={id,_html:"",textContent:"",value:__defaults[id]||"",disabled:false,style:{},dataset:{},className:"",
 classList:{_s:new Set(),toggle(c,f){f?this._s.add(c):this._s.delete(c);},add(c){this._s.add(c);},remove(c){this._s.delete(c);},contains(c){return this._s.has(c);}},
 scrollIntoView(){}, addEventListener(){}, click(){ if(this.onclick) return this.onclick(); }};
 Object.defineProperty(e,"innerHTML",{get(){return this._html;},set(v){this._html=String(v);}}); return e; }
const __els={};
global.document={ getElementById:id=>__els[id]||(__els[id]=__el(id)), querySelectorAll:()=>[], createElement:()=>__el("x") };
global.window=global; global.navigator={clipboard:{writeText:async()=>{}}};
const { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, Keypair, ComputeBudgetProgram } = require("@solana/web3.js");
'''
asserts = '''
const __sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ await __sleep(45000);
 const assert=(c,m)=>{ console.log((c?"PASS":"FAIL")+" "+m); if(!c) process.exitCode=1; };
 assert(pmMarkets.length===19,"pm markets 19: "+pmMarkets.length);
 assert(pmLive===true,"pm live mode");
 assert(!$("pmMarketList").innerHTML.includes("NaN")&&!$("pmMarketList").innerHTML.includes("undefined"),"pm list no NaN/undefined");
 assert(String($("pmSwaps").textContent)==="94","swaps 94: "+$("pmSwaps").textContent);
 assert($("pmVolume").textContent.includes("1439.23"),"volume: "+$("pmVolume").textContent);
 assert(allMarkets.length>0,"PerpGuard markets loaded: "+allMarkets.length);
 const jm = allMarkets.find(x=>x.addr==="GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE");
 assert(!!jm,"judge market present in demo market list");
 if(jm) console.log("JUDGE MARKET state="+jm.state+" outcome="+jm.outcome+" resolvedTwap="+(jm.resolvedTwap>0n?(Number(jm.resolvedTwap)/1e6).toFixed(4):"0")+" question="+jm.question);
 const resHtml = ($("resolvedList")||{}).innerHTML||"";
 const mktHtml = ($("marketList")||{}).innerHTML||"";
 assert(!resHtml.includes("NaN")&&!resHtml.includes("undefined"),"resolution render no NaN/undefined");
 assert(!mktHtml.includes("NaN")&&!mktHtml.includes("undefined"),"market render no NaN/undefined");
 if(jm && jm.state===1) assert(resHtml.includes(jm.question)||mktHtml.includes("Resolved"),"judge market shown resolved");
 console.log("V2 HARNESS DONE"); process.exit(process.exitCode||0);
})().catch(e=>{console.error("HARNESS ERR",e);process.exit(1);});
'''
out = stub + script + asserts
(ROOT / "pmamm/v2-harness.cjs").write_text(out)
print("harness written", len(out))
