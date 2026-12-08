import urllib.request, json, time
W="A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED"
def rpc(url,m,p):
    d=json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}).encode()
    req=urllib.request.Request(url,data=d,headers={"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=60) as r: return r.status, r.read().decode()[:200]
    except Exception as e: return -1, str(e)[:200]
for i in range(6):
    st,b=rpc("https://api.devnet.solana.com","getBalance",[W])
    bal=json.loads(b)["result"]["value"]
    print(f"iter {i} balance={bal/1e9:.3f} SOL", flush=True)
    if bal>=3_000_000_000: break
    st,b=rpc("https://solana-devnet.g.alchemy.com/v2/demo","requestAirdrop",[W,1000000000])
    print(" airdrop:",st,b[:150], flush=True)
    time.sleep(50)
print("topup done", flush=True)
