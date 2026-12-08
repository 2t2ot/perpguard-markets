# App patch — replace CoinGecko price fetch with guarded Pyth read

**For:** whoever owns `repo/app/index.html` tonight (it is being edited in parallel — apply this snippet after that edit lands; do not merge blindly).
**Effect:** "Fetch live price" + auto-push read the real Pyth devnet push account (SOL/USD) through the app's existing RPC, apply PerpGuard ingest guards (G1–G7), and only then set the price field. CoinGecko remains as fallback. This makes the demo's keeper path genuinely Pyth-fed in the browser, matching the standalone keeper.

## Snippet (drop-in replacement for the `fetchPriceBtn` handler)

```js
// Pyth devnet push feed (PriceUpdateV2). Read directly from RPC — no API key.
const PYTH_SOL = {
  account: "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE",
  feedId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  receiver: "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ",
};
async function fetchPythSol() {
  const rpcUrl = $("rpc").value.trim();
  const r = await fetch(rpcUrl, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo",
      params: [PYTH_SOL.account, { encoding: "base64", commitment: "confirmed" }] }) });
  const j = await r.json();
  const v = j.result && j.result.value;
  if (!v) throw new Error("Pyth feed account missing");
  if (v.owner !== PYTH_SOL.receiver) throw new Error("G1: not owned by Pyth receiver");
  const data = Uint8Array.from(atob(v.data[0]), c => c.charCodeAt(0));
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const verif = data[40];
  const feedId = [...data.slice(41, 73)].map(b => b.toString(16).padStart(2, "0")).join("");
  const priceRaw = dv.getBigInt64(73, true), confRaw = dv.getBigUint64(81, true);
  const expo = dv.getInt32(89, true), pub = Number(dv.getBigInt64(93, true));
  if (feedId !== PYTH_SOL.feedId) throw new Error("G2: feed mismatch");
  if (verif !== 1) throw new Error("G3: not fully verified");
  if (expo > 0 || expo < -18) throw new Error("G4: implausible exponent " + expo);
  const price = Number(priceRaw) * 10 ** expo, conf = Number(confRaw) * 10 ** expo;
  const age = Math.floor(Date.now() / 1000) - pub, confBps = conf * 10000 / price;
  if (!(price > 0)) throw new Error("G5: non-positive price");
  if (age > 180) throw new Error("G6: stale Pyth print (" + age + "s)");
  if (confBps > 50) throw new Error("G7: confidence too wide (" + confBps.toFixed(1) + " bps)");
  return { price, age, confBps };
}
$("fetchPriceBtn").onclick = async () => {
  try {
    const p = await fetchPythSol();
    $("priceUsd").value = p.price.toFixed(4);
    log("Pyth SOL $" + p.price.toFixed(4) + " (age " + p.age + "s, conf " + p.confBps.toFixed(1) + " bps, guards G1-G7 passed)");
  } catch (e) {
    log("Pyth guard/fetch failed (" + e.message + ") — falling back to CoinGecko");
    try {
      const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd");
      const j = await r.json(); $("priceUsd").value = j.solana.usd; log("live SOL $" + j.solana.usd + " (CoinGecko fallback)");
    } catch (e2) { log("price fetch failed, use manual: " + e2.message); }
  }
};
```

## Auto-push refresh (one-line change inside the existing auto-push interval)

Before each `pushPrice()` in the 20 s interval, refresh from Pyth so auto-push never pushes a stale manual value:

```js
// inside the setInterval callback, replace `pushPrice()` with:
fetchPythSol().then(p => { $("priceUsd").value = p.price.toFixed(4); return pushPrice(); })
  .catch(e => log("auto-push skipped (Pyth guard): " + e.message));
```

Skipping on guard failure is the correct behavior — the on-chain TWAP would rather have fewer prints than a bad one, and G9 (≥3 prints, ≥½ span) still protects settlement.

## Copy changes to make alongside

- Price field label: `SOL price USD (manual)` → `SOL price USD (Pyth-fed; manual override for spike demo)`.
- Keep the manual spike demo working: the spike test *needs* a manual $200 print — label it as the attack demo ("spike the manual price to $200 and push once — watch TWAP barely move"), which is already the README's step 5. The Pyth path is the honest-keeper path; the manual path is the adversary path. Both belong in the demo, labeled.
- Resolution panel: add one line showing the live Pyth print (price/age/confidence) next to "Feed TWAP now" — reuse `fetchPythSol()` on refresh. Judges see oracle → guards → TWAP in one glance.

## Verification after applying

1. Load demo, click fetch → log shows `Pyth SOL $… (age …s, conf … bps, guards G1-G7 passed)`.
2. Enable auto-push → each push preceded by a fresh Pyth value; `push_price` txs confirm.
3. Disconnect network / bad RPC → CoinGecko fallback logs, manual path still works.
4. Spike demo unchanged: manual $200 push → TWAP moves ~1%.
