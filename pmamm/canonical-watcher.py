import urllib.request, json, time, subprocess, os
W="A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED"
LOG="/home/hatch/workspace/hackathons/solana-perpguard/pmamm/canonical-watcher.log"
def log(m):
    line=f"[{time.strftime('%H:%M:%S')}] {m}"; print(line, flush=True)
    open(LOG,"a").write(line+"\n")
for i in range(60):
    try:
        d=json.dumps({"wallet":W}).encode()
        req=urllib.request.Request("https://pm-amm-devnet.vercel.app/api/faucet",data=d,headers={"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=30) as r:
            body=r.read().decode()[:250]; log(f"faucet {r.status} {body}")
            if r.status==200:
                log("FAUCET OPEN - running canonical lifecycle")
                subprocess.run(["node","canonical-lifecycle.cjs"], cwd="/home/hatch/workspace/hackathons/solana-perpguard/pmamm")
                log("canonical lifecycle finished; re-run: node metrics.cjs && node gen-docs.cjs")
                break
    except urllib.error.HTTPError as e:
        log(f"faucet {e.code} {e.read().decode()[:150]}")
    except Exception as e:
        log(f"faucet err {str(e)[:120]}")
    time.sleep(300)
log("watcher done")
