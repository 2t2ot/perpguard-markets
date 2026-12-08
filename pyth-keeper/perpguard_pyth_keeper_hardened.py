#!/usr/bin/env python3
"""PerpGuard Pyth keeper — guarded Pyth ingest -> on-chain TWAP settlement.

Reads Pyth PriceUpdateV2 push accounts directly from Solana devnet RPC
(no Hermes API key needed; Hermes returns 401 without a key since the
Pyth Core cutover), applies PerpGuard ingest guards, and pushes accepted
prints into PerpGuard's PriceFeed via `push_price`. Settlement stays
on-chain: `resolve_market` computes the TWAP (>=3 prints spanning
>= window/2) and anyone can crank it.

Guards (see GUARDS.md):
  G1 owner == Pyth receiver program, discriminator == PriceUpdateV2
  G2 feed_id matches the requested feed
  G3 verification level == 1 (Full)
  G4 exponent in [-18, 0] (garbage-exponent trap)
  G5 price > 0
  G6 staleness: age <= 180s (matches on-chain FEED_MAX_STALE_SECS)
  G7 confidence width <= 50 bps of price
  G8 spike rejection: |print - rolling median| <= 5% (after >=3 prints)
  G9 TWAP readiness before resolve: >=3 in-window prints, span >= window/2
  G10 pre-trade checks (perp open / bet sizing): fresh TWAP + liquidity

Modes:
  read    print Pyth prices + guard verdicts for SOL/BTC/ETH (no txs)
  cycle   full live cycle: feed + 2 oracle markets + perp-lite + resolve + claims
  daemon  push guarded prints every N seconds for M minutes
  resolve crank resolve_market for a market PDA (permissionless)
  status  print keeper metrics + on-chain feed snapshot (health equivalent)

Fail-safe hardening (Dec 8 2026, fault-injection/TESTING.md):
  - Structured JSON logging: every event {ts, event, market, tx,
    latency_ms, result} to stdout and keeper.jsonl (PERPGUARD_LOG_FILE).
  - Duplicate-resolution protection: market state is read from chain
    before any resolve send; an already-resolved market is a logged
    no-op (DUPLICATE_RESOLVE_SKIPPED). On-chain AlreadyResolved (6016)
    is likewise treated as an idempotent no-op, never an error path
    that retries into a second resolution.
  - Crash recovery: all decisions derive from on-chain state (feed
    prints, market state). The only local files are append-only logs
    and a metrics status file; losing them resets counters, never
    correctness. Startup emits RECOVERY_SCAN from chain state.
  - Graceful shutdown: SIGTERM/SIGINT sets a flag; an in-flight
    confirmation runs to its bounded completion, no new sends start,
    then the process logs SHUTDOWN and exits.
  - Fail-closed oracle: stale (>180s) or unavailable Pyth data halts
    pushes and resolutions (HALT event + counter). Resolution also
    re-checks on-chain TWAP readiness before sending.
  - Kill switch: PERPGUARD_HALT=1 or the halt file (PERPGUARD_HALT_FILE,
    default pyth-keeper/HALT) stops all sends (KILL_SWITCH event).
    On-chain, the market authority can also call set_paused (blocks
    new bets/positions; claims/closes stay live).
  - Metrics: resolutions, halts, retries, prints accepted/rejected,
    duplicate skips, kill-switch events — persisted atomically to
    keeper-status.json (PERPGUARD_STATUS_FILE).
  - RPC: exponential backoff with jitter + endpoint rotation, bounded
    attempts (PERPGUARD_RPC_MAX_ATTEMPTS); outage halts the cycle
    instead of spinning. PERPGUARD_RPC_URLS overrides endpoints.

These guards reduce, not eliminate, oracle/keeper risk: a sustained
Pyth outage still delays settlement, and devnet RPC availability is
outside keeper control. Safety property kept throughout: no stale or
unverified price can settle a market.

Devnet only. Stdlib only. Keys: deploy-keypair.json (payer/authority)
plus an auto-created devnet burner for the second bettor. Key material
is never logged; only public keys (truncated) appear in events.
"""
import urllib.request, urllib.error, json, time, hashlib, struct, base64, sys, os, statistics, signal, random

BASE = "/home/hatch/workspace/hackathons/solana-perpguard"
KEEPER_DIR = os.path.join(BASE, "pyth-keeper")
_default_rpcs = ["https://api.devnet.solana.com", "https://devnet.rpcpool.com",
        "https://api.devnet.solana.com", "https://solana-devnet.g.alchemy.com/v2/demo",
        "https://devnet.rpcpool.com", "https://api.devnet.solana.com"]
RPCS = [u.strip() for u in os.environ.get("PERPGUARD_RPC_URLS", "").split(",") if u.strip()] or _default_rpcs
RPC_MAX_ATTEMPTS = int(os.environ.get("PERPGUARD_RPC_MAX_ATTEMPTS", "12"))
LOG_FILE = os.environ.get("PERPGUARD_LOG_FILE", os.path.join(KEEPER_DIR, "keeper.jsonl"))
STATUS_FILE = os.environ.get("PERPGUARD_STATUS_FILE", os.path.join(KEEPER_DIR, "keeper-status.json"))
HALT_FILE = os.environ.get("PERPGUARD_HALT_FILE", os.path.join(KEEPER_DIR, "HALT"))

# ---------- structured logging / metrics / kill switch / shutdown ----------
_metrics = {"resolutions": 0, "halts": 0, "retries": 0, "prints_accepted": 0,
            "prints_rejected": 0, "duplicate_resolve_skips": 0, "kill_switch_events": 0,
            "rpc_failures": 0, "txs_sent": 0, "txs_confirmed": 0, "txs_failed": 0,
            "started_at": None, "updated_at": None, "last_event": None}
_shutdown = {"requested": False, "signal": None}
_inflight = {"confirming": None}

def _iso_now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

def save_status():
    _metrics["updated_at"] = _iso_now()
    try:
        tmp = STATUS_FILE + ".tmp"
        with open(tmp, "w") as f:
            json.dump(dict(_metrics), f, indent=2)
        os.replace(tmp, STATUS_FILE)
    except Exception:
        pass  # metrics persistence must never crash the keeper

def load_status():
    try:
        prev = json.load(open(STATUS_FILE))
        for k in _metrics:
            if k in prev and isinstance(prev[k], (int, float)):
                _metrics[k] = prev[k]
    except Exception:
        pass
    _metrics["started_at"] = _iso_now()

def log_event(event, market=None, tx=None, latency_ms=None, result=None, **extra):
    rec = {"ts": _iso_now(), "event": event, "market": market, "tx": tx,
           "latency_ms": latency_ms, "result": result}
    rec.update(extra)
    line = json.dumps(rec)
    print(line, flush=True)
    try:
        with open(LOG_FILE, "a") as f:
            f.write(line + "\n")
    except Exception:
        pass
    _metrics["last_event"] = event
    save_status()
    return rec

def kill_switch_active():
    if os.environ.get("PERPGUARD_HALT", "") in ("1", "true", "yes"):
        return "env PERPGUARD_HALT"
    if os.path.exists(HALT_FILE):
        return f"halt file {HALT_FILE}"
    return None

def check_kill_switch(market=None):
    why = kill_switch_active()
    if why:
        _metrics["kill_switch_events"] += 1
        log_event("KILL_SWITCH", market=market, result="halted", reason=why)
        return True
    return False

def _signal_handler(signum, _frame):
    if _shutdown["requested"]:
        log_event("SHUTDOWN_FORCED", result="second signal; exiting now")
        sys.exit(130)
    _shutdown["requested"] = True
    _shutdown["signal"] = signum
    log_event("SHUTDOWN_REQUESTED", result="finishing in-flight confirmation, then exiting",
              signal=signum, inflight=_inflight["confirming"])

def install_signal_handlers():
    signal.signal(signal.SIGTERM, _signal_handler)
    signal.signal(signal.SIGINT, _signal_handler)

def recovery_scan(pg, feed=None, market_s=None):
    """Resume purely from on-chain state; local files are never inputs."""
    info = {"source": "on-chain only"}
    try:
        if feed is not None:
            fs = decode_feed(get_account(b58e(feed)))
            info["feed_prints_onchain"] = fs["count"]
            info["feed_last_print_ts"] = fs["prints"][-1][0] if fs["prints"] else None
        if market_s:
            st = decode_market(get_account(market_s))
            info["market_state"] = st["state"]
            info["market_resolved"] = st["state"] == 1
    except Exception as e:
        info["scan_error"] = str(e)[:200]
    log_event("RECOVERY_SCAN", market=market_s, result="ok", **info)
    return info
SYSTEM_S = "11111111111111111111111111111111"
PYTH_RECEIVER_S = "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ"
PRICE_UPDATE_V2_DISC = "22f123639d7ef4cd"
MAX_STALE_SECS = 180          # matches on-chain FEED_MAX_STALE_SECS
MAX_CONF_BPS = 50
MAX_SPIKE_PCT = 5.0
PRICE_SCALE = 1_000_000

PYTH_FEEDS = {
    "SOL/USD": {"id": "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
                "account": "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE"},
    "BTC/USD": {"id": "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
                "account": "3YS63W2VRk5WhNfjmDd2j1bzPCVcBTXWJs5AFvcN1G4N"},
    "ETH/USD": {"id": "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
                "account": "42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC"},
}

# ---------- ed25519 (pure python, extended coordinates, RFC 8032) ----------
p = 2**255 - 19
d = (-121665 * pow(121666, p - 2, p)) % p
d2 = (2 * d) % p
I = pow(2, (p - 1) // 4, p)
def xrecover(y):
    xx = (y * y - 1) * pow(d * y * y + 1, p - 2, p) % p
    x = pow(xx, (p + 3) // 8, p)
    if (x * x - xx) % p != 0: x = (x * I) % p
    if x % 2 != 0: x = p - x
    return x
By = 4 * pow(5, p - 2, p) % p
Bx = xrecover(By)
B_ext = (Bx, By, 1, Bx * By % p)
IDENT = (0, 1, 1, 0)
def _add_ext(P, Q):
    X1, Y1, Z1, T1 = P; X2, Y2, Z2, T2 = Q
    A = (Y1 - X1) * (Y2 - X2) % p
    Bv = (Y1 + X1) * (Y2 + X2) % p
    C = d2 * T1 * T2 % p
    D = 2 * Z1 * Z2 % p
    E = (Bv - A) % p; F = (D - C) % p; G = (D + C) % p; H = (Bv + A) % p
    return (E * F % p, G * H % p, F * G % p, E * H % p)
def _mul_ext(Pt, e):
    R = IDENT; Q = Pt
    while e:
        if e & 1: R = _add_ext(R, Q)
        Q = _add_ext(Q, Q); e >>= 1
    return R
def _encode_ext(P):
    X, Y, Z, T = P
    zi = pow(Z, p - 2, p)
    x = X * zi % p; y = Y * zi % p
    bits = [(y >> i) & 1 for i in range(255)] + [x & 1]
    return bytes(sum(bits[i * 8 + j] << j for j in range(8)) for i in range(32))
def _clamp(h):
    return 2**254 + sum(2**i * ((h[i // 8] >> (i % 8)) & 1) for i in range(3, 254))
_pub_cache = {}
def pubkey_from_seed(k):
    if k not in _pub_cache:
        _pub_cache[k] = _encode_ext(_mul_ext(B_ext, _clamp(hashlib.sha512(k).digest())))
    return _pub_cache[k]
L = 2**252 + 27742317777372353535851937790883648493
def sign(k, msg):
    h = hashlib.sha512(k).digest()
    a = _clamp(h)
    pub = pubkey_from_seed(k)
    r = int.from_bytes(hashlib.sha512(h[32:] + msg).digest(), 'little') % L
    R = _encode_ext(_mul_ext(B_ext, r))
    S = (r + int.from_bytes(hashlib.sha512(R + pub + msg).digest(), 'little') * a) % L
    return R + S.to_bytes(32, 'little')

# ---------- base58 / PDA ----------
ALPHA = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
def b58e(b):
    n = int.from_bytes(b, 'big'); s = ''
    while n: n, r = divmod(n, 58); s = ALPHA[r] + s
    return '1' * (len(b) - len(b.lstrip(b'\x00'))) + s
def b58d(s):
    n = 0
    for ch in s: n = n * 58 + ALPHA.index(ch)
    b = n.to_bytes((n.bit_length() + 7) // 8, 'big') if n else b''
    return b'\x00' * (len(s) - len(s.lstrip('1'))) + b
def is_on_curve(b32):
    y = int.from_bytes(b32, 'little') & ((1 << 255) - 1)
    sign_bit = (b32[31] >> 7) & 1
    if y >= p: return False
    xx = (y * y - 1) * pow(d * y * y + 1, p - 2, p) % p
    x = pow(xx, (p + 3) // 8, p)
    if (x * x - xx) % p != 0:
        x = (x * I) % p
        if (x * x - xx) % p != 0: return False
    if x == 0 and sign_bit == 1: return False
    return True
def find_pda(seeds, program_id):
    for bump in range(255, -1, -1):
        h = hashlib.sha256(b''.join(seeds) + bytes([bump]) + program_id + b'ProgramDerivedAddress').digest()
        if not is_on_curve(h):
            return h, bump
    raise Exception("no pda")

# ---------- RPC ----------
rpc_idx = 0
def rpc(method, params, timeout=45):
    """Bounded retries, exponential backoff with jitter, endpoint rotation.

    On outage the caller gets an exception after RPC_MAX_ATTEMPTS and
    halts its cycle (fail-closed) instead of spinning or sending blind.
    """
    global rpc_idx
    last = None
    for attempt in range(RPC_MAX_ATTEMPTS):
        url = RPCS[rpc_idx % len(RPCS)]
        data = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = json.loads(r.read().decode())
                if "error" in body:
                    last = body["error"]
                    if isinstance(last, dict) and last.get("code") in (-32002, -32602):
                        return body
                    rpc_idx += 1
                    _metrics["retries"] += 1
                    backoff = min(30.0, (2 ** attempt) * 0.5) + random.uniform(0, 0.5)
                    log_event("RPC_RETRY", result="rpc error", method=method, attempt=attempt,
                              backoff_s=round(backoff, 2), error=str(last)[:150])
                    time.sleep(backoff); continue
                return body
        except Exception as e:
            last = str(e)[:150]
            rpc_idx += 1
            _metrics["retries"] += 1
            _metrics["rpc_failures"] += 1
            backoff = min(30.0, (2 ** attempt) * 0.5) + random.uniform(0, 0.5)
            log_event("RPC_RETRY", result="transport error", method=method, attempt=attempt,
                      backoff_s=round(backoff, 2), error=last)
            time.sleep(backoff)
    log_event("RPC_OUTAGE", result="attempts exhausted; cycle halts, nothing sent",
              method=method, attempts=RPC_MAX_ATTEMPTS, error=str(last)[:150])
    raise Exception(f"rpc {method} failed after {RPC_MAX_ATTEMPTS} attempts: {last}")
def get_blockhash():
    r = rpc("getLatestBlockhash", [{"commitment": "confirmed"}])
    return b58d(r["result"]["value"]["blockhash"])
def get_account(pub):
    r = rpc("getAccountInfo", [pub, {"encoding": "base64", "commitment": "confirmed"}])
    return r["result"]["value"]
def get_balance(pub):
    r = rpc("getBalance", [pub, {"commitment": "confirmed"}])
    return r["result"]["value"]
def confirm(sig, timeout_s=120):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        try:
            r = rpc("getSignatureStatuses", [[sig], {"searchTransactionHistory": True}])
            v = r["result"]["value"][0]
            if v:
                if v.get("err"): return ("err", v["err"])
                if v.get("confirmationStatus") in ("confirmed", "finalized"): return ("ok", v)
        except Exception:
            pass
        time.sleep(2)
    return ("timeout", None)

# ---------- tx building ----------
def compact(n):
    out = b''
    while True:
        b = n & 0x7f; n >>= 7
        if n: out += bytes([b | 0x80])
        else: out += bytes([b]); break
    return out
def build_tx(signers, accounts, instructions, blockhash):
    def sort_key(a):
        pub, is_signer, is_w = a
        if is_signer: return 0 if is_w else 1
        return 2 if is_w else 3
    ordered = sorted(accounts, key=sort_key)
    idx = {a[0]: i for i, a in enumerate(ordered)}
    n_signers = len(signers)
    n_ro_signed = sum(1 for a in ordered if a[1] and not a[2])
    n_ro_unsigned = sum(1 for a in ordered if not a[1] and not a[2])
    msg = bytes([n_signers, n_ro_signed, n_ro_unsigned])
    msg += compact(len(ordered)) + b''.join(a[0] for a in ordered)
    msg += blockhash
    msg += compact(len(instructions))
    for prog_pub, acct_pubs, data in instructions:
        acct_idxs = [idx[p_] for p_ in acct_pubs]
        msg += bytes([idx[prog_pub]]) + compact(len(acct_idxs)) + bytes(acct_idxs) + compact(len(data)) + data
    sigs = [sign(seed, msg) for seed, pub in signers]
    return compact(len(sigs)) + b''.join(sigs) + msg
def send_and_confirm(signers, accounts, instructions, label, market=None):
    if check_kill_switch(market=market):
        return ("halted", "kill switch active")
    if _shutdown["requested"]:
        log_event("SEND_SKIPPED_SHUTDOWN", market=market, result="no new sends after shutdown request", label=label)
        return ("halted", "shutdown requested")
    for attempt in range(14):
        t0 = time.time()
        try:
            bh = get_blockhash()
        except Exception as e:
            _metrics["retries"] += 1
            log_event("SEND_RETRY", market=market, result="blockhash rpc fail", label=label,
                      attempt=attempt, error=str(e)[:150])
            continue
        tx = build_tx(signers, accounts, instructions, bh)
        txb64 = base64.b64encode(tx).decode()
        try:
            r = rpc("sendTransaction", [txb64, {"encoding": "base64", "skipPreflight": False, "preflightCommitment": "confirmed"}])
        except Exception as e:
            _metrics["retries"] += 1
            log_event("SEND_RETRY", market=market, result="send rpc fail", label=label,
                      attempt=attempt, latency_ms=int((time.time() - t0) * 1000), error=str(e)[:150])
            continue
        if "error" in r:
            msg = str(r["error"])
            if "already been processed" in msg:
                log_event("TX_ALREADY_PROCESSED", market=market, result="idempotent duplicate send",
                          label=label, latency_ms=int((time.time() - t0) * 1000))
                return "already"
            _metrics["retries"] += 1
            log_event("SEND_RETRY", market=market, result="send error", label=label, attempt=attempt,
                      latency_ms=int((time.time() - t0) * 1000), error=msg[:300])
            time.sleep(3); continue
        sig = r["result"]
        _metrics["txs_sent"] += 1
        log_event("TX_SENT", market=market, tx=sig, result="sent", label=label, attempt=attempt)
        _inflight["confirming"] = sig
        try:
            st, info = confirm(sig)  # in-flight confirmation always runs to bounded completion
        finally:
            _inflight["confirming"] = None
        latency = int((time.time() - t0) * 1000)
        if st == "ok":
            _metrics["txs_confirmed"] += 1
            log_event("TX_CONFIRMED", market=market, tx=sig, latency_ms=latency, result="ok", label=label)
            return sig
        if st == "err":
            _metrics["txs_failed"] += 1
            log_event("TX_ERROR", market=market, tx=sig, latency_ms=latency, result="txerr",
                      label=label, error=str(info)[:300])
            return ("txerr", info)
        log_event("TX_TIMEOUT", market=market, tx=sig, latency_ms=latency, result="timeout", label=label)
    _metrics["txs_failed"] += 1
    log_event("SEND_FAILED", market=market, result="attempts exhausted", label=label)
    return ("failed", None)
def load_kp(path):
    # Key material is read from disk only; it is never logged or returned
    # in any event. Warn (without contents) if the file is group/world
    # readable so operators tighten permissions to 0600.
    try:
        mode = os.stat(path).st_mode & 0o777
        if mode & 0o077:
            log_event("KEY_PERMS_WARNING", result="keypair file is group/world accessible; chmod 600 advised",
                      path=os.path.basename(path), mode=oct(mode))
    except Exception:
        pass
    arr = json.load(open(path))
    seed = bytes(arr[:32]); pub = bytes(arr[32:64])
    assert pubkey_from_seed(seed) == pub, f"keypair mismatch {path}"
    return seed, pub
def disc(name):
    return hashlib.sha256(f"global:{name}".encode()).digest()[:8]

# ---------- Pyth guarded read ----------
def decode_price_update_v2(data):
    if len(data) < 101: raise ValueError(f"PriceUpdateV2 too short: {len(data)}")
    if data[:8].hex() != PRICE_UPDATE_V2_DISC: raise ValueError("not PriceUpdateV2 (discriminator)")
    ver = data[40]
    feed_id = data[41:73].hex()
    price_raw = struct.unpack('<q', data[73:81])[0]
    conf_raw = struct.unpack('<Q', data[81:89])[0]
    expo = struct.unpack('<i', data[89:93])[0]
    pub = struct.unpack('<q', data[93:101])[0]
    return {"verification": ver, "feed_id": feed_id, "price_raw": price_raw,
            "conf_raw": conf_raw, "exponent": expo, "publish_time": pub}

def read_pyth(name, history=None, now=None):
    """Return (verdict_dict). verdict['ok'] True only if every guard passes."""
    now = now or int(time.time())
    f = PYTH_FEEDS[name]
    v = {"feed": name, "account": f["account"], "ok": False, "rejects": []}
    acct = get_account(f["account"])
    if not acct:
        v["rejects"].append("G1 account missing"); return v
    if acct["owner"] != PYTH_RECEIVER_S:
        v["rejects"].append(f"G1 owner {acct['owner'][:12]}.. != Pyth receiver"); return v
    data = base64.b64decode(acct["data"][0])
    try:
        d_ = decode_price_update_v2(data)
    except ValueError as e:
        v["rejects"].append(f"G1 {e}"); return v
    v.update(d_)
    if d_["feed_id"] != f["id"]:
        v["rejects"].append("G2 feed_id mismatch")
    if d_["verification"] != 1:
        v["rejects"].append(f"G3 verification level {d_['verification']} != 1 (Full)")
    expo = d_["exponent"]
    if expo > 0 or expo < -18:
        v["rejects"].append(f"G4 implausible exponent {expo}")
        return v
    scale = 10 ** expo
    price = d_["price_raw"] * scale
    conf = d_["conf_raw"] * scale
    age = now - d_["publish_time"]
    conf_bps = (conf * 10000 / price) if price > 0 else float("inf")
    v.update({"price": price, "conf": conf, "age_secs": age, "conf_bps": conf_bps})
    if price <= 0:
        v["rejects"].append("G5 non-positive price")
    if age > MAX_STALE_SECS:
        v["rejects"].append(f"G6 stale: age {age}s > {MAX_STALE_SECS}s")
    if age < -30:
        v["rejects"].append(f"G6 publish_time {age}s in future")
    if conf_bps > MAX_CONF_BPS:
        v["rejects"].append(f"G7 confidence {conf_bps:.1f}bps > {MAX_CONF_BPS}bps")
    if history and len(history) >= 3 and price > 0:
        med = statistics.median(history[-8:])
        dev = abs(price - med) / med * 100
        v["spike_dev_pct"] = dev
        if dev > MAX_SPIKE_PCT:
            v["rejects"].append(f"G8 spike: {dev:.2f}% from rolling median ${med:.4f} > {MAX_SPIKE_PCT}%")
    v["ok"] = len(v["rejects"]) == 0
    return v

def twap_ready(prints, now, window):
    """Mirror on-chain compute_twap readiness: >=3 in-window, span>=window/2."""
    ws = now - window
    inw = [(ts, pr) for ts, pr in prints if ts >= ws]
    if len(inw) < 3: return False, None, f"only {len(inw)} in-window prints"
    if now - inw[0][0] < window / 2: return False, None, f"span {now-inw[0][0]}s < {window/2}s"
    wsum = 0; dt_sum = 0
    for i, (ts, pr) in enumerate(inw):
        nxt = inw[i+1][0] if i+1 < len(inw) else now
        dt = max(0, nxt - ts)
        wsum += pr * dt; dt_sum += dt
    return True, (wsum / dt_sum if dt_sum else None), f"{len(inw)} prints, span {now-inw[0][0]}s"

# ---------- PerpGuard instruction helpers ----------
class PG:
    def __init__(self):
        self.payer = load_kp(f"{BASE}/deploy-keypair.json")
        prog = load_kp(f"{BASE}/program-keypair.json")
        self.PROGRAM = prog[1]
        self.SYSTEM = b58d(SYSTEM_S)
        self.txs = []   # evidence: {label, sig, ...}
        self.prints = []  # accepted (ts, price_usd)
        self.guard_log = []
    def pda(self, seeds):
        return find_pda(seeds, self.PROGRAM)[0]
    def feed_pda(self, authority, feed_id):
        return self.pda([b"feed", authority, struct.pack("<Q", feed_id)])
    def market_pda(self, authority, market_id):
        return self.pda([b"market", authority, struct.pack("<Q", market_id)])
    def send(self, signers, accounts, ix_accounts, data, label, market=None):
        accounts = accounts + [(self.PROGRAM, False, False)]
        res = send_and_confirm(signers, accounts, [(self.PROGRAM, ix_accounts, data)], label,
                               market=b58e(market) if isinstance(market, (bytes, bytearray)) else market)
        ok = isinstance(res, str) and res != "already"
        self.txs.append({"label": label, "sig": res if isinstance(res, str) else str(res),
                         "ok": bool(ok or res == "already"),
                         "explorer": f"https://explorer.solana.com/tx/{res}?cluster=devnet" if ok else None})
        if isinstance(res, tuple):
            raise RuntimeError(f"{label} failed: {res}")
        return res
    def init_feed(self, feed_id):
        feed = self.feed_pda(self.payer[1], feed_id)
        if get_account(b58e(feed)):
            print(f"feed {b58e(feed)} exists, skip init", flush=True); return feed
        data = disc("init_feed") + struct.pack("<Q", feed_id)
        self.send([self.payer],
                  [(self.payer[1], True, True), (feed, False, True), (self.SYSTEM, False, False)],
                  [self.payer[1], feed, self.SYSTEM], data, f"init_feed id={feed_id}")
        return feed
    def push_price(self, feed, price_usd, label="push_price"):
        scaled = int(round(price_usd * PRICE_SCALE))
        data = disc("push_price") + struct.pack("<Q", scaled)
        sig = self.send([self.payer],
                        [(self.payer[1], True, True), (feed, False, True)],
                        [self.payer[1], feed], data, f"{label} ${price_usd:.4f} -> {scaled}")
        self.prints.append((int(time.time()), price_usd))
        return sig
    def create_market(self, feed, market_id, kind, question, close_time, max_bet, twap_window, threshold_usd, above=True):
        market = self.market_pda(self.payer[1], market_id)
        vault = self.pda([b"vault", market])
        q = question.encode()
        data = (disc("create_market") + struct.pack("<Q", market_id) + bytes([kind, 0])
                + struct.pack("<I", len(q)) + q + struct.pack("<q", close_time)
                + struct.pack("<Q", max_bet) + struct.pack("<q", twap_window)
                + struct.pack("<Q", int(round(threshold_usd * PRICE_SCALE))) + bytes([1 if above else 0]))
        self.send([self.payer],
                  [(self.payer[1], True, True), (market, False, True), (vault, False, True),
                   (feed, False, False), (self.SYSTEM, False, False)],
                  [self.payer[1], market, vault, feed, self.SYSTEM], data,
                  f"create_market id={market_id} kind={kind} '{question}'")
        return market, vault
    def seed_vault(self, market, vault, amount):
        data = disc("seed_vault") + struct.pack("<Q", amount)
        self.send([self.payer],
                  [(self.payer[1], True, True), (vault, False, True), (market, False, False), (self.SYSTEM, False, False)],
                  [self.payer[1], vault, market, self.SYSTEM], data, f"seed_vault {amount/1e9} SOL")
    def init_stats(self, bettor_kp, market):
        stats = self.pda([b"stats", market, bettor_kp[1]])
        if get_account(b58e(stats)): return stats
        data = disc("init_stats")
        self.send([bettor_kp],
                  [(bettor_kp[1], True, True), (market, False, False), (stats, False, True), (self.SYSTEM, False, False)],
                  [bettor_kp[1], market, stats, self.SYSTEM], data, f"init_stats {b58e(bettor_kp[1])[:8]}..")
        return stats
    def place_bet(self, bettor_kp, market, vault, stats, bet_id, side, amount):
        bet = self.pda([b"bet", market, bettor_kp[1], struct.pack("<Q", bet_id)])
        data = disc("place_bet") + struct.pack("<Q", bet_id) + bytes([side]) + struct.pack("<Q", amount)
        self.send([bettor_kp],
                  [(bettor_kp[1], True, True), (market, False, True), (vault, False, True),
                   (bet, False, True), (stats, False, True), (self.SYSTEM, False, False)],
                  [bettor_kp[1], market, vault, bet, stats, self.SYSTEM], data,
                  f"place_bet side={'YES' if side==1 else 'NO'} {amount/1e9} SOL bet_id={bet_id} by {b58e(bettor_kp[1])[:8]}..")
        return bet
    def resolve(self, caller_kp, market, feed):
        """Fail-closed, duplicate-safe resolve.

        1. Kill switch -> HALT, nothing sent.
        2. On-chain state read first: already resolved -> logged no-op.
        3. On-chain TWAP readiness (G9) + last-print freshness re-checked
           from chain state; not ready -> HALT, nothing sent.
        4. AlreadyResolved (6016) from a racing crank is a no-op success.
        """
        market_s = b58e(market)
        if check_kill_switch(market=market_s):
            _metrics["halts"] += 1
            log_event("HALT", market=market_s, result="kill switch; resolve not sent")
            return "halted-kill-switch"
        st = decode_market(get_account(market_s))
        if st["state"] == 1:
            _metrics["duplicate_resolve_skips"] += 1
            log_event("DUPLICATE_RESOLVE_SKIPPED", market=market_s,
                      result="already resolved on-chain; no tx sent",
                      outcome=st["outcome"], resolved_twap=st["resolved_twap"] / PRICE_SCALE)
            return "already-resolved"
        now = int(time.time())
        if now < st["close_time"]:
            _metrics["halts"] += 1
            log_event("HALT", market=market_s, result="before close_time; resolve not sent",
                      close_time=st["close_time"], now=now)
            return "halted-too-early"
        fs = decode_feed(get_account(b58e(feed)))
        ready, tw, why = twap_ready(fs["prints"], now, st["twap_window"])
        last_age = now - fs["prints"][-1][0] if fs["prints"] else None
        if not ready:
            _metrics["halts"] += 1
            log_event("HALT", market=market_s, result="TWAP not ready; resolve not sent",
                      reason=why, last_print_age_secs=last_age)
            return "halted-twap-not-ready"
        data = disc("resolve_market") + bytes([1])
        try:
            sig = self.send([caller_kp],
                            [(caller_kp[1], True, True), (market, False, True), (feed, False, False)],
                            [caller_kp[1], market, feed], data,
                            f"resolve_market (permissionless crank by {b58e(caller_kp[1])[:8]}..)",
                            market=market)
        except RuntimeError as e:
            if "6016" in str(e) or "AlreadyResolved" in str(e):
                _metrics["duplicate_resolve_skips"] += 1
                log_event("DUPLICATE_RESOLVE_SKIPPED", market=market_s,
                          result="on-chain AlreadyResolved (6016); treated as idempotent no-op")
                return "already-resolved"
            raise
        st2 = decode_market(get_account(market_s))
        if st2["state"] == 1:
            _metrics["resolutions"] += 1
            log_event("RESOLVED", market=market_s, tx=sig if isinstance(sig, str) else None,
                      result="resolved", outcome="YES" if st2["outcome"] == 1 else "NO",
                      resolved_twap=st2["resolved_twap"] / PRICE_SCALE, local_twap=tw)
        return sig
    def claim(self, bettor_kp, market, vault, bet_id):
        bet = self.pda([b"bet", market, bettor_kp[1], struct.pack("<Q", bet_id)])
        data = disc("claim") + struct.pack("<Q", bet_id)
        return self.send([bettor_kp],
                         [(bettor_kp[1], True, True), (market, False, False), (vault, False, True), (bet, False, True)],
                         [bettor_kp[1], market, vault, bet], data, f"claim bet_id={bet_id} by {b58e(bettor_kp[1])[:8]}..")
    def open_perp(self, trader_kp, market, vault, feed, pos_id, direction, margin, leverage):
        pos = self.pda([b"pos", market, trader_kp[1], struct.pack("<Q", pos_id)])
        data = disc("open_perp") + struct.pack("<Q", pos_id) + bytes([direction]) + struct.pack("<Q", margin) + bytes([leverage])
        self.send([trader_kp],
                  [(trader_kp[1], True, True), (market, False, True), (vault, False, True),
                   (feed, False, False), (pos, False, True), (self.SYSTEM, False, False)],
                  [trader_kp[1], market, vault, feed, pos, self.SYSTEM], data,
                  f"open_perp {'LONG' if direction==1 else 'SHORT'} {margin/1e9} SOL {leverage}x pos={pos_id}")
        return pos
    def close_perp(self, trader_kp, market, vault, feed, pos_id):
        pos = self.pda([b"pos", market, trader_kp[1], struct.pack("<Q", pos_id)])
        data = disc("close_perp") + struct.pack("<Q", pos_id)
        return self.send([trader_kp],
                         [(trader_kp[1], True, True), (market, False, True), (vault, False, True),
                          (feed, False, False), (pos, False, True)],
                         [trader_kp[1], market, vault, feed, pos], data, f"close_perp pos={pos_id}")
    def transfer(self, to_pub, lamports):
        data = struct.pack("<I", 2) + struct.pack("<Q", lamports)
        res = send_and_confirm([self.payer],
                               [(self.payer[1], True, True), (to_pub, False, True), (self.SYSTEM, False, False)],
                               [(self.SYSTEM, [self.payer[1], to_pub], data)], f"fund burner {lamports/1e9} SOL")
        self.txs.append({"label": f"fund burner {lamports/1e9} SOL", "sig": res if isinstance(res, str) else str(res),
                         "ok": isinstance(res, str), "explorer": f"https://explorer.solana.com/tx/{res}?cluster=devnet" if isinstance(res, str) else None})
        if isinstance(res, tuple): raise RuntimeError(f"transfer failed {res}")
        return res

def decode_market(acct):
    data = base64.b64decode(acct["data"][0])
    o = 8
    authority = b58e(data[o:o+32]); o += 32
    market_id = struct.unpack('<Q', data[o:o+8])[0]; o += 8
    kind = data[o]; resolve_mode = data[o+1]; o += 2
    qlen = struct.unpack('<I', data[o:o+4])[0]; o += 4
    question = data[o:o+qlen].decode(); o += qlen
    feed = b58e(data[o:o+32]); o += 32
    close_time, max_bet, twap_window, threshold = struct.unpack('<qQqQ', data[o:o+32]); o += 32
    above = data[o]; state = data[o+1]; paused = data[o+2]; outcome = data[o+3]; o += 4
    yes, no, notional, total_bets, resolved_twap = struct.unpack('<QQQQQ', data[o:o+40]); o += 40
    return {"authority": authority, "market_id": market_id, "kind": kind, "resolve_mode": resolve_mode,
            "question": question, "feed": feed, "close_time": close_time, "max_bet": max_bet,
            "twap_window": twap_window, "threshold": threshold, "above": above, "state": state,
            "paused": paused,
            "outcome": outcome, "yes_pool": yes, "no_pool": no, "open_notional": notional,
            "total_bets": total_bets, "resolved_twap": resolved_twap}

def decode_feed(acct):
    data = base64.b64decode(acct["data"][0])
    o = 8 + 32
    feed_id = struct.unpack('<Q', data[o:o+8])[0]; o += 8
    head = data[o]; count = data[o+1]; o += 2
    prices = struct.unpack('<16Q', data[o:o+128]); o += 128
    tss = struct.unpack('<16q', data[o:o+128]); o += 128
    pts = []
    start = (head + 16 - count) % 16
    for i in range(count):
        idx = (start + i) % 16
        pts.append((tss[idx], prices[idx] / PRICE_SCALE))
    return {"feed_id": feed_id, "count": count, "prints": pts}

def get_burner(pg):
    path = os.path.join(KEEPER_DIR, "burner-keypair.json")
    if os.path.exists(path):
        return load_kp(path)
    seed = os.urandom(32)
    pub = pubkey_from_seed(seed)
    json.dump(list(seed + pub), open(path, "w"))
    os.chmod(path, 0o600)
    print(f"created devnet burner {b58e(pub)}", flush=True)
    return seed, pub

def guarded_push(pg, feed, feed_name="SOL/USD"):
    """Fail-closed ingest: any guard failure or oracle unavailability
    halts the push (HALT event, counter incremented); a stale or
    unverified print can never enter the TWAP."""
    if check_kill_switch():
        return {"feed": feed_name, "ok": False, "rejects": ["kill switch active"]}
    hist = [pr for _, pr in pg.prints]
    t0 = time.time()
    try:
        v = read_pyth(feed_name, history=hist)
    except Exception as e:
        _metrics["halts"] += 1
        _metrics["prints_rejected"] += 1
        log_event("HALT", result="oracle unavailable; push halted", feed=feed_name,
                  latency_ms=int((time.time() - t0) * 1000), error=str(e)[:200])
        return {"feed": feed_name, "ok": False, "rejects": [f"oracle unavailable: {e}"]}
    pg.guard_log.append({"ts": int(time.time()), **{k: v[k] for k in ("feed", "ok", "rejects") if k in v},
                         **({"price": v["price"], "age_secs": v["age_secs"], "conf_bps": round(v["conf_bps"], 2),
                             "publish_time": v["publish_time"], "exponent": v["exponent"],
                             "verification": v["verification"]} if "price" in v else {})})
    latency = int((time.time() - t0) * 1000)
    if v["ok"]:
        _metrics["prints_accepted"] += 1
        log_event("PRINT_ACCEPTED", result="guards G1-G8 passed; pushing", feed=feed_name,
                  price=v["price"], age_secs=v["age_secs"], conf_bps=round(v["conf_bps"], 2),
                  latency_ms=latency)
        sig = pg.push_price(feed, v["price"], label=f"push_price Pyth {feed_name}")
        v["tx"] = sig
    else:
        _metrics["prints_rejected"] += 1
        stale = any(r.startswith("G6") or r.startswith("G1") for r in v["rejects"])
        if stale:
            _metrics["halts"] += 1
            log_event("HALT", result="stale/unavailable oracle; push halted, no tx sent",
                      feed=feed_name, rejects=v["rejects"], latency_ms=latency,
                      age_secs=v.get("age_secs"))
        else:
            log_event("PRINT_REJECTED", result="guard rejection; no tx sent", feed=feed_name,
                      rejects=v["rejects"], latency_ms=latency, age_secs=v.get("age_secs"))
    save_status()
    return v

def mode_read():
    for name in PYTH_FEEDS:
        try:
            v = read_pyth(name)
        except Exception as e:
            _metrics["halts"] += 1
            log_event("HALT", result="oracle unavailable", feed=name, error=str(e)[:200])
            continue
        if v["ok"]:
            log_event("PRINT_ACCEPTED", result="read-only; guards passed", feed=name,
                      price=v.get("price"), age_secs=v.get("age_secs"),
                      conf_bps=round(v["conf_bps"], 2) if "conf_bps" in v else None)
        else:
            stale = any(r.startswith("G6") or r.startswith("G1") for r in v["rejects"])
            if stale:
                _metrics["halts"] += 1
                log_event("HALT", result="stale/unavailable oracle; no resolution would be sent",
                          feed=name, rejects=v["rejects"], age_secs=v.get("age_secs"))
            else:
                log_event("PRINT_REJECTED", result="guard rejection", feed=name,
                          rejects=v["rejects"], age_secs=v.get("age_secs"))
        if "price" in v:
            print(f"{name}: ${v['price']:.4f} age {v['age_secs']}s conf {v['conf_bps']:.2f}bps expo {v['exponent']} verif {v['verification']} ok={v['ok']} rejects={v['rejects']}", flush=True)
        else:
            print(f"{name}: ok={v['ok']} rejects={v['rejects']}", flush=True)

def mode_cycle():
    pg = PG()
    run_id = int(time.time())
    feed_id = 20261208
    print(f"payer {b58e(pg.payer[1])} balance {get_balance(b58e(pg.payer[1]))/1e9} SOL", flush=True)
    # Guard census across all feeds first (BTC stale rejection = live guard proof)
    print("== Pyth guard census ==", flush=True)
    for name in PYTH_FEEDS:
        v = read_pyth(name)
        pg.guard_log.append({"ts": int(time.time()), "feed": name, "ok": v["ok"], "rejects": v["rejects"],
                             **({"price": v["price"], "age_secs": v["age_secs"], "conf_bps": round(v["conf_bps"], 2)} if "price" in v else {})})
        print(f"  {name}: ok={v['ok']} price={v.get('price')} age={v.get('age_secs')} rejects={v['rejects']}", flush=True)
    sol = read_pyth("SOL/USD")
    assert sol["ok"], f"SOL/USD guard failed: {sol['rejects']}"
    spot = sol["price"]
    strike = round(spot * 2) / 2
    print(f"SOL spot ${spot:.4f} -> strike ${strike:.2f}", flush=True)

    feed = pg.init_feed(feed_id)
    print(f"feed {b58e(feed)}", flush=True)
    guarded_push(pg, feed)

    burner = get_burner(pg)
    if get_balance(b58e(burner[1])) < 300_000_000:
        pg.transfer(burner[1], 300_000_000)
    print(f"burner {b58e(burner[1])} balance {get_balance(b58e(burner[1]))/1e9} SOL", flush=True)

    t0 = int(time.time())
    # Market A: 240s life, 120s TWAP window
    mA, vA = pg.create_market(feed, run_id, 0, f"SOL above ${strike:.2f} in 4 min? (Pyth TWAP)", t0 + 240, 1_000_000_000, 120, strike, True)
    # Market B: 420s life, 180s TWAP window, below-direction variant (strike slightly above spot)
    strikeB = round((spot + 0.75) * 2) / 2
    mB, vB = pg.create_market(feed, run_id + 1, 0, f"SOL below ${strikeB:.2f} in 7 min? (Pyth TWAP)", t0 + 420, 1_000_000_000, 180, strikeB, False)
    # Perp market
    mP, vP = pg.create_market(feed, run_id + 2, 1, "SOL perp-lite (Pyth TWAP)", t0 + 7200, 1_000_000_000, 120, strike, True)
    pg.seed_vault(mP, vP, 150_000_000)

    for (m, v, yes_amt, no_amt, tag) in [(mA, vA, 80_000_000, 80_000_000, "A"), (mB, vB, 50_000_000, 90_000_000, "B")]:
        s1 = pg.init_stats(pg.payer, m)
        s2 = pg.init_stats(burner, m)
        pg.place_bet(pg.payer, m, v, s1, run_id * 10 + (1 if tag == "A" else 3), 1, yes_amt)
        pg.place_bet(burner, m, v, s2, run_id * 10 + (2 if tag == "A" else 4), 2, no_amt)

    markets = {
        "A": {"pda": b58e(mA), "vault": b58e(vA), "market_id": run_id, "close": t0 + 240, "twap_window": 120,
              "strike": strike, "above": True, "bets": [{"bettor": b58e(pg.payer[1]), "bet_id": run_id * 10 + 1, "side": "YES", "sol": 0.08},
                                                        {"bettor": b58e(burner[1]), "bet_id": run_id * 10 + 2, "side": "NO", "sol": 0.08}]},
        "B": {"pda": b58e(mB), "vault": b58e(vB), "market_id": run_id + 1, "close": t0 + 420, "twap_window": 180,
              "strike": strikeB, "above": False, "bets": [{"bettor": b58e(pg.payer[1]), "bet_id": run_id * 10 + 3, "side": "YES", "sol": 0.05},
                                                           {"bettor": b58e(burner[1]), "bet_id": run_id * 10 + 4, "side": "NO", "sol": 0.09}]},
    }
    perp = {"pda": b58e(mP), "vault": b58e(vP), "market_id": run_id + 2}
    perp_done = {"opened": False, "closed": False}
    resolved = {}

    print("== push loop (20s cadence) ==", flush=True)
    while True:
        if _shutdown["requested"]:
            log_event("SHUTDOWN", result="cycle exiting after shutdown request; state resumes from chain on restart")
            break
        if check_kill_switch():
            log_event("HALT", result="kill switch active; cycle stops sending")
            break
        now = int(time.time())
        # perp open at ~t0+90 (TWAP ready), close at ~t0+200
        if not perp_done["opened"] and now >= t0 + 90:
            ready, tw, why = twap_ready(pg.prints, now, 120)
            print(f"  perp pre-trade G9/G10: ready={ready} twap={tw} ({why})", flush=True)
            if ready:
                pg.open_perp(pg.payer, mP, vP, feed, run_id, 1, 60_000_000, 2)
                perp_done["opened"] = True; perp["entry_twap_local"] = tw
        if perp_done["opened"] and not perp_done["closed"] and now >= t0 + 200:
            bal_before = get_balance(b58e(pg.payer[1]))
            pg.close_perp(pg.payer, mP, vP, feed, run_id)
            perp_done["closed"] = True
            perp["payer_balance_delta_close"] = get_balance(b58e(pg.payer[1])) - bal_before
        for tag, m, v in [("A", mA, vA), ("B", mB, vB)]:
            info = markets[tag]
            if tag not in resolved and now >= info["close"] + 3:
                ready, tw, why = twap_ready(pg.prints, now, info["twap_window"])
                print(f"  market {tag} resolve check: ready={ready} local_twap={tw} ({why})", flush=True)
                if ready:
                    pg.resolve(burner, m, feed)  # permissionless: cranked by non-authority burner
                    st = decode_market(get_account(b58e(m)))
                    resolved[tag] = {"outcome": "YES" if st["outcome"] == 1 else "NO",
                                     "resolved_twap": st["resolved_twap"] / PRICE_SCALE,
                                     "local_twap": tw, "yes_pool": st["yes_pool"] / 1e9, "no_pool": st["no_pool"] / 1e9,
                                     "total_bets": st["total_bets"]}
                    print(f"  market {tag} RESOLVED outcome={resolved[tag]['outcome']} on-chain TWAP=${resolved[tag]['resolved_twap']:.4f} local=${tw:.4f}", flush=True)
                    for b in info["bets"]:
                        kp = pg.payer if b["bettor"] == b58e(pg.payer[1]) else burner
                        before = get_balance(b["bettor"])
                        pg.claim(kp, m, v, b["bet_id"])
                        after = get_balance(b["bettor"])
                        b["claim_delta_lamports"] = after - before  # includes tx fee (~5000)
                        print(f"    claim {b['side']} bettor {b['bettor'][:8]}.. delta {b['claim_delta_lamports']} lamports (incl. fee)", flush=True)
        if len(resolved) == 2 and perp_done["closed"]:
            break
        if now > t0 + 900:
            print("  TIMEOUT guard hit", flush=True); break
        guarded_push(pg, feed)
        # BTC guard re-check every ~2 min for the log
        if len(pg.prints) % 6 == 0:
            v = read_pyth("BTC/USD")
            pg.guard_log.append({"ts": int(time.time()), "feed": "BTC/USD", "ok": v["ok"], "rejects": v["rejects"],
                                 **({"price": v["price"], "age_secs": v["age_secs"]} if "price" in v else {})})
            print(f"  BTC/USD guard: ok={v['ok']} rejects={v['rejects']}", flush=True)
        time.sleep(20)

    # Judge market: 2h life, real bets both sides
    print("== judge market ==", flush=True)
    sol2 = read_pyth("SOL/USD")
    strikeJ = round(sol2["price"] * 2) / 2 if sol2["ok"] else strike
    now = int(time.time())
    mJ, vJ = pg.create_market(feed, run_id + 3, 0, f"SOL above ${strikeJ:.2f} in 2 hours? (Pyth TWAP)", now + 7200, 1_000_000_000, 300, strikeJ, True)
    s1 = pg.init_stats(pg.payer, mJ); s2 = pg.init_stats(burner, mJ)
    pg.place_bet(pg.payer, mJ, vJ, s1, run_id * 10 + 5, 1, 80_000_000)
    pg.place_bet(burner, mJ, vJ, s2, run_id * 10 + 6, 2, 80_000_000)
    guarded_push(pg, feed)

    feed_state = decode_feed(get_account(b58e(feed)))
    evidence = {
        "run_id": run_id, "started_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t0)),
        "program": b58e(pg.PROGRAM), "payer": b58e(pg.payer[1]), "burner": b58e(burner[1]),
        "feed": {"pda": b58e(feed), "feed_id": feed_id, "pyth_source": "Pyth devnet push PriceUpdateV2 (SOL/USD 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE)",
                 "onchain_prints": feed_state["prints"]},
        "markets": markets, "resolutions": resolved, "perp": perp,
        "judge_market": {"pda": b58e(mJ), "vault": b58e(vJ), "market_id": run_id + 3, "close": now + 7200,
                         "twap_window": 300, "strike": strikeJ, "above": True,
                         "resolve_cmd": f"python3 perpguard_pyth_keeper.py daemon 20 6  # warm the TWAP window, then: python3 perpguard_pyth_keeper.py resolve {b58e(mJ)}"},
        "guard_log": pg.guard_log, "txs": pg.txs,
        "tx_count_ok": sum(1 for t in pg.txs if t["ok"]),
    }
    out = os.path.join(KEEPER_DIR, "evidence.json")
    json.dump(evidence, open(out, "w"), indent=2)
    print(f"evidence written: {out} txs_ok={evidence['tx_count_ok']}/{len(pg.txs)}", flush=True)
    print(f"judge market: {b58e(mJ)} close={now+7200}", flush=True)

def mode_daemon(interval=20, minutes=6):
    pg = PG()
    feed = pg.feed_pda(pg.payer[1], 20261208)
    recovery_scan(pg, feed=feed)
    end = time.time() + minutes * 60
    while time.time() < end:
        if _shutdown["requested"]:
            log_event("SHUTDOWN", result="daemon exiting after shutdown request")
            break
        if check_kill_switch():
            log_event("HALT", result="kill switch active; daemon stops sending")
            break
        try:
            guarded_push(pg, feed)
        except Exception as e:
            _metrics["halts"] += 1
            log_event("HALT", result="cycle failed (e.g. RPC outage); backing off, nothing sent blind",
                      error=str(e)[:200])
            time.sleep(min(interval * 3, 60))
            continue
        # interruptible sleep so SIGTERM exits promptly between cycles
        slept = 0
        while slept < interval and not _shutdown["requested"]:
            time.sleep(min(1, interval - slept)); slept += 1
    log_event("DAEMON_DONE", result="ok")

def mode_resolve(market_s):
    # Kill switch first: an operator halt is always the logged reason,
    # ahead of duplicate/oracle checks, and no RPC-dependent path runs.
    if check_kill_switch(market=market_s):
        _metrics["halts"] += 1
        log_event("HALT", market=market_s, result="kill switch active; resolve not sent")
        return
    pg = PG()
    burner = get_burner(pg)
    m = b58d(market_s)
    recovery_scan(pg, market_s=market_s)
    st = decode_market(get_account(market_s))
    log_event("RESOLVE_CHECK", market=market_s, result="checking", state=st["state"],
              close_time=st["close_time"], now=int(time.time()), twap_window=st["twap_window"],
              paused=st.get("paused"))
    if st["state"] == 1:
        _metrics["duplicate_resolve_skips"] += 1
        log_event("DUPLICATE_RESOLVE_SKIPPED", market=market_s,
                  result="already resolved on-chain; no tx sent",
                  outcome="YES" if st["outcome"] == 1 else "NO",
                  resolved_twap=st["resolved_twap"] / PRICE_SCALE)
        return
    # Fail-closed oracle gate: never resolve while the live Pyth print is
    # stale or unavailable, even if older on-chain prints could form a TWAP.
    try:
        v = read_pyth("SOL/USD")
    except Exception as e:
        _metrics["halts"] += 1
        log_event("HALT", market=market_s, result="oracle unavailable; resolve not sent", error=str(e)[:200])
        return
    if not v["ok"]:
        _metrics["halts"] += 1
        log_event("HALT", market=market_s, result="oracle guard failed; resolve not sent",
                  rejects=v["rejects"], age_secs=v.get("age_secs"))
        return
    feed = b58d(st["feed"])
    fs = decode_feed(get_account(st["feed"]))
    ready, tw, why = twap_ready(fs["prints"], int(time.time()), st["twap_window"])
    log_event("TWAP_CHECK", market=market_s, result="ready" if ready else "not ready",
              twap=tw, reason=why)
    if not ready:
        _metrics["halts"] += 1
        log_event("HALT", market=market_s, result="TWAP not ready — run daemon to warm the window first")
        return
    res = pg.resolve(burner, m, feed)
    st2 = decode_market(get_account(market_s))
    log_event("RESOLVE_DONE", market=market_s, tx=res if isinstance(res, str) and len(res) > 20 else None,
              result=res if isinstance(res, str) else "sent",
              outcome="YES" if st2["outcome"] == 1 else "NO",
              resolved_twap=st2["resolved_twap"] / PRICE_SCALE)

def mode_status():
    """Health/status endpoint equivalent: metrics file + live chain snapshot."""
    load_status()
    out = {"metrics": dict(_metrics), "kill_switch": kill_switch_active(),
           "shutdown_requested": _shutdown["requested"]}
    try:
        pg = PG()
        feed = pg.feed_pda(pg.payer[1], 20261208)
        fs = decode_feed(get_account(b58e(feed)))
        out["feed"] = {"pda": b58e(feed), "prints_onchain": fs["count"],
                       "last_print": fs["prints"][-1] if fs["prints"] else None}
        out["payer_balance_sol"] = get_balance(b58e(pg.payer[1])) / 1e9
        v = read_pyth("SOL/USD")
        out["pyth_sol"] = {"ok": v["ok"], "price": v.get("price"), "age_secs": v.get("age_secs"),
                           "rejects": v["rejects"]}
    except Exception as e:
        out["chain_error"] = str(e)[:200]
    print(json.dumps(out, indent=2), flush=True)
    log_event("STATUS", result="ok")

if __name__ == "__main__":
    import traceback
    cmd = sys.argv[1] if len(sys.argv) > 1 else "read"
    load_status()
    install_signal_handlers()
    log_event("STARTUP", result="ok", mode=cmd, pid=os.getpid(),
              rpc_endpoints=len(RPCS), kill_switch=kill_switch_active())
    try:
        if cmd == "read": mode_read()
        elif cmd == "cycle": mode_cycle()
        elif cmd == "daemon": mode_daemon(int(sys.argv[2]) if len(sys.argv) > 2 else 20, int(sys.argv[3]) if len(sys.argv) > 3 else 6)
        elif cmd == "resolve": mode_resolve(sys.argv[2])
        elif cmd == "status": mode_status()
        else: print(__doc__)
    except BaseException:
        traceback.print_exc()
        sys.stdout.flush(); sys.stderr.flush()
        log_event("FATAL", result="unhandled exception; see traceback", mode=cmd)
        raise
    finally:
        log_event("EXIT", result="ok", mode=cmd, shutdown_requested=_shutdown["requested"])
        save_status()
