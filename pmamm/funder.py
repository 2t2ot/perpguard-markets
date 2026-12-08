import urllib.request, json, time
W="A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED"
def post(url, payload, timeout=60):
    d=json.dumps(payload).encode()
    req=urllib.request.Request(url,data=d,headers={"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=timeout) as r: return r.status, r.read().decode()[:250]
    except urllib.error.HTTPError as e: return e.code, e.read().decode()[:250]
    except Exception as e: return -1, str(e)[:150]
def bal():
    st,b=post("https://api.devnet.solana.com",{"jsonrpc":"2.0","id":1,"method":"getBalance","params":[W]})
    try: return json.loads(b)["result"]["value"]
    except: return -1
last_faucet=0
for i in range(40):
    b=bal(); print(f"[{time.strftime('%H:%M:%S')}] iter {i} SOL={b/1e9:.3f}", flush=True)
    if b>=2_500_000_000: print("TARGET REACHED", flush=True); break
    st,body=post("https://solana-devnet.g.alchemy.com/v2/demo",{"jsonrpc":"2.0","id":1,"method":"requestAirdrop","params":[W,1000000000]})
    print(" alchemy:",st,body[:140], flush=True)
    if time.time()-last_faucet>900:
        last_faucet=time.time()
        st,body=post("https://pm-amm-devnet.vercel.app/api/faucet",{"wallet":W})
        print(" pmamm faucet:",st,body[:200], flush=True)
        if st==200: print(" FAUCET OPEN - mUSDC claimed", flush=True)
    time.sleep(90)
print("funder done", flush=True)
