// Attack Lab harness: math vs v2 ground truth + headless page run (DOM stub, RPC failing fast).
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const L = require("./lab-math.js");
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name + (extra ? " — " + extra : "")); } else { fail++; console.log("FAIL " + name + (extra ? " — " + extra : "")); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// --- 1) v2 replay ground truth (on-chain TWAP $60.957378, lift +3.32%, NO unchanged) ---
const rp = L.replayV2();
ok("v2 replay TWAP ≈ $60.957378", near(rp.twap, 60.957378, 0.001), "got " + rp.twap.toFixed(6));
ok("v2 replay lift ≈ +3.32%", near(rp.liftPct, 3.32, 0.05), "got " + rp.liftPct.toFixed(3));
ok("v2 replay outcome NO, single-print YES", rp.outcome === "NO" && rp.singlePrintOutcome === "YES");
ok("v2 replay sufficiency ok (7 prints, span 103s)", rp.ok && rp.used === 7 && rp.span === 103);

// --- 2) scenario math: +40% held 9s in 120s window → lift 3.0%, outcome unchanged ---
const sc = L.buildScenario({ fair: 59, window: 120, cadence: 20, spikePct: 40, spikeSecs: 9, strike: 70.8, above: true });
ok("scenario +40%/9s lift ≈ 3.0%", near(sc.liftPct, 3.0, 0.05), "got " + sc.liftPct.toFixed(3));
ok("scenario outcome unchanged NO, single-print YES", sc.outcomeWith === "NO" && sc.outcomeWithout === "NO" && sc.singlePrintOutcome === "YES");
const scFlip = L.buildScenario({ fair: 59, window: 120, cadence: 20, spikePct: 40, spikeSecs: 61, strike: 70.8, above: true });
ok("scenario +40%/61s flips to YES", scFlip.outcomeWith === "YES", "twap " + scFlip.twapWith.toFixed(2));

// --- 3) manipulation-cost monotonicity ---
let mono = true, prev = -1;
for (const t of [1, 2, 5, 10, 20, 40]) { const mc = L.manipulationCost({ window: 120, cadence: 20, spikePct: 40, targetPct: t }); if (mc.secs < prev) mono = false; prev = mc.secs; }
ok("manipulation cost secs monotone in target", mono);
let mono2 = true; prev = Infinity;
for (const s of [5, 10, 20, 40, 100]) { const mc = L.manipulationCost({ window: 120, cadence: 20, spikePct: s, targetPct: 5 }); if (mc.secs > prev) mono2 = false; prev = mc.secs; }
ok("manipulation cost secs antitone in spike size", mono2);
const mc5 = L.manipulationCost({ window: 120, cadence: 20, spikePct: 40, targetPct: 5 });
ok("MC +5% @40% spike = 15s / 1 print", near(mc5.secs, 15, 0.01) && mc5.prints === 1, JSON.stringify(mc5));
const fc = L.flipCost({ fair: 59, strike: 70.8, above: true, window: 120, cadence: 20, spikePct: 40 });
ok("flip cost 1.20x strike @40% = 60s / 3 prints", near(fc.secs, 60, 0.01) && fc.prints === 3, JSON.stringify(fc));

// --- 4) whale cap vs on-chain proof (33.3% blocked, maxAllowed 0.0142857) ---
const wc = L.whaleCap({ sidePool: 0.1, otherPool: 0, maxBet: 0.02, bet: 0.02, existing: 0.02 });
ok("whale 33.3% share blocked (6012)", wc.blocked && wc.blockedShare && near(wc.sharePct, 33.333, 0.01), wc.sharePct.toFixed(2) + "%");
ok("whale maxAllowed = 0.0142857 SOL", near(wc.maxAllowed, 0.0142857, 0.0001));
const wcAbs = L.whaleCap({ sidePool: 0.1, otherPool: 0, maxBet: 0.02, bet: 0.03, existing: 0 });
ok("whale over-max-bet blocked (6011)", wcAbs.blockedAbs);
const wcOk = L.whaleCap({ sidePool: 0.1, otherPool: 0, maxBet: 0.02, bet: 0.008, existing: 0.02 });
ok("within-cap 0.008 bet allowed (25.9%)", !wcOk.blocked && near(wcOk.sharePct, 25.926, 0.05), wcOk.sharePct.toFixed(2) + "%");

// --- 5) no NaN across the slider grid ---
let nanFree = true;
for (const s of [5, 25, 40, 75, 100]) for (const d of [0, 1, 9, 30, 60, 120]) for (const b of [0.01, 0.05, 0.5, 2]) {
  const r = L.buildScenario({ fair: 59, window: 120, cadence: 20, spikePct: s, spikeSecs: d, strike: 70.8, above: true });
  const w = L.whaleCap({ sidePool: 0.1, otherPool: 0.08, maxBet: 0.02, bet: b, existing: 0 });
  const m = L.manipulationCost({ window: 120, cadence: 20, spikePct: s, targetPct: 5 });
  if (![r.twapWith, r.twapWithout, r.liftPct, w.sharePct, w.maxAllowed, m.secs].every(v => v === null || isFinite(v))) nanFree = false;
}
ok("no NaN/Infinity across slider grid", nanFree);

// --- 6) headless page run ---
const html = fs.readFileSync(path.join(ROOT, "repo/app/index.html"), "utf8");
ok("page has attacklab/candle/blinks sections", html.includes('id="attacklab"') && html.includes('id="candleclose"') && html.includes('id="blinks"'));
let script = html.slice(html.indexOf('<script type="module">') + 22, html.lastIndexOf("</script>"));
script = script.replace(/import \{[^}]*\} from "https:\/\/esm\.sh[^"]*";/, "/* web3 import stubbed */");
try { new Function(script); ok("page script syntax valid", true); } catch (e) { ok("page script syntax valid", false, e.message); }

const defaults = { rpc: "https://api.devnet.solana.com", programId: "t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t", pmAmount: "5", pmSlippage: "100", pmMaxTrade: "25", betAmount: "0.2", feedId: "1", priceUsd: "142.50", marketId: "1", closeMins: "5", maxBet: "1", twapWindow: "120", threshold: "145", question: "SOL above $145 at close?", kind: "0", resolveMode: "0", above: "1", betSide: "1", attestedOutcome: "1", direction: "1", leverage: "2", margin: "0.3", seedAmount: "2", walletAddr: "", walletBal: "", marketAddr: "", feedAddr: "", myBetId: "", myPosId: "", labSpike: "40", labDur: "9", labBet: "0.05", labMarket: "synthetic" };
function el(id) { const e = { id, _html: "", textContent: "", value: defaults[id] || "", disabled: false, style: {}, dataset: {}, className: "", max: "",
  classList: { _s: new Set(), toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); }, add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
  scrollIntoView() {}, addEventListener() {}, click() { if (this.onclick) return this.onclick(); } };
  Object.defineProperty(e, "innerHTML", { get() { return this._html; }, set(v) { this._html = String(v); } }); return e; }
const els = {};
global.document = { getElementById: id => els[id] || (els[id] = el(id)), querySelectorAll: () => [], createElement: () => el("x") };
global.window = global; global.navigator = { clipboard: { writeText: async () => {} } };
global.location = { search: "?blink=1&market=AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau&side=yes&amount=5" };
global.fetch = async () => { throw new Error("RPC stubbed offline"); };
const realSetTimeout = setTimeout;
global.setInterval = () => 0;
const timeouts = []; global.setTimeout = (fn, ms) => { timeouts.push(fn); return 0; };

const web3 = require(path.join(ROOT, "pmamm/node_modules/@solana/web3.js"));
Object.assign(global, { Connection: web3.Connection, PublicKey: web3.PublicKey, Transaction: web3.Transaction, TransactionInstruction: web3.TransactionInstruction, SystemProgram: web3.SystemProgram, Keypair: web3.Keypair, ComputeBudgetProgram: web3.ComputeBudgetProgram });
global.crypto = require("crypto").webcrypto;

(async () => {
  try {
    eval(script.replace(/loadAll\(\); loadPmAmm\(\); showPythNow\(\); loadPmMarkets\(\); setTimeout\(loadActivity, 4000\);/, "/* boot loads stubbed in harness */") + ";global.__setMarkets = m => { allMarkets = m; };");
    ok("page script executes headless", true);
  } catch (e) { ok("page script executes headless", false, e.message); }
  try {
    await labLoadLive();
    ok("labLoadLive renders (snapshot fallback path)", els.labTwapWith.textContent.includes("$"), "twapWith=" + els.labTwapWith.textContent + " fair=" + els.labFair.textContent);
    ok("lab outcome unchanged at 40%/9s", els.labOutcome.innerHTML.includes("unchanged"), els.labOutcome.innerHTML);
    ok("lab manipulation-cost text present", els.labMc.innerHTML.includes("Cost to move TWAP by +5%") && els.labMc.innerHTML.includes("15s"), els.labMc.innerHTML.slice(0, 120));
    ok("lab whale wall rendered", els.labWhaleBar.innerHTML.includes("30% cap wall"));
    ok("lab chart rendered", els.labChart.innerHTML.includes("<svg"));
    labReplay();
    ok("replay TWAP $60.96 on page", els.labTwapWith.textContent === "$60.96", els.labTwapWith.textContent);
    ok("replay lift +3.32% on page", els.labLift.textContent.includes("+3.32%"), els.labLift.textContent);
    ok("replay links present", els.labReplayLinks.innerHTML.includes("4c2Bs8UGGtTKbQys2puzckpkoCWhmwNgYyaLcZ4KoyZCWuTDcJ33Rn31VJcRQM9rJuUUJMt256jjzQBWbkmuUvHw"));
    els.labSpike.value = "100"; els.labDur.value = "120"; els.labBet.value = "2"; await labLoadLive();
    const blob = [els.labTwapWith.textContent, els.labLift.textContent, els.labMc.innerHTML, els.labWhale.innerHTML].join(" ");
    ok("extreme sliders: no NaN/undefined on page", !/NaN|undefined/.test(blob), blob.slice(0, 140));
    ok("extreme sliders: flip verdict shown", els.labVerdict.innerHTML.includes("flips"), els.labVerdict.innerHTML.slice(0, 80));
    // market card manipulation line
    window.__pythPrice = 59.0;
    __setMarkets([{ addr: "TestAddr1111111111111111111111111111111111", question: "SOL above $70.80?", kind: 0, resolveMode: 0, state: 0, paused: false, outcome: 0, yes: 50000000n, no: 50000000n, totalBets: 2n, maxBet: 500000000n, twapWindow: 120n, threshold: 70800000n, above: true, closeTime: 1999999999n, resolvedTwap: 0n }]);
    renderMarkets();
    ok("market card shows manipulation cost", els.marketList.innerHTML.includes("Manipulation cost") && els.marketList.innerHTML.includes("≥15s") && els.marketList.innerHTML.includes("$29.50 at risk"), els.marketList.innerHTML.slice(0, 200));
    blinkShow();
    ok("blink card pre-fills from URL params", els.blinkCard.innerHTML.includes("Blink:") && els.blinkCard.innerHTML.includes("SOL above $100"), els.blinkCard.innerHTML.slice(0, 120));
    ok("blink list links rendered", els.blinkList.innerHTML.includes("actions/market/"));
  } catch (e) { ok("headless lab interactions", false, e.stack.split("\n").slice(0, 3).join(" | ")); }
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
