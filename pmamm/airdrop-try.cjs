const W="A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED";
const urls=["https://solana-devnet.g.alchemy.com/v2/demo","https://rpc.ankr.com/solana_devnet","https://solana-devnet.rpc.extrnode.com","https://devnet.helius-rpc.com/?api-key=YOUR_HELIUS_KEY","https://api.devnet.solana.com"];
(async()=>{
  for (const url of urls){
    try {
      const r = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"requestAirdrop",params:[W,500000000]})});
      console.log(url.split("/")[2], r.status, (await r.text()).slice(0,180));
    } catch(e){ console.log(url.split("/")[2],"ERR",e.message.slice(0,80)); }
  }
  const r = await fetch("https://api.devnet.solana.com",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"getBalance",params:[W]})});
  console.log("balance:", (await r.json()).result.value/1e9);
})();
