#!/usr/bin/env bash
# =============================================================================
# start-mining.sh — the easy way to mine SOST (V30000 FINAL.1). Read it before running it.
#
# Two ways to mine. Pick one:
#
#   A) REMOTE node (default): you already reach a synced node over RPC, for example an SSH tunnel
#      to your VPS on 127.0.0.1:18232. Nothing else is started: only the miner runs here.
#        bash start-mining.sh --wallet ~/.sost/mining.json --label MY_LABEL --address sost1...
#
#   B) LOCAL node (--local): no VPS. Starts your own node in the background, waits until it has
#      caught up with the network, then mines.
#        bash start-mining.sh --local --wallet ~/.sost/mining.json --label MY_LABEL
#
# Other commands (same options):
#   check       verify the wallet (key -> address, label, file permissions) and the RPC; mines nothing
#   status      height + Jackpot V2 eligibility of your address
#   bind        NODE_BIND for YOUR node key (Jackpot V2, optional). Builds and verifies it; it is
#               only sent with --broadcast
#   heartbeat   one heartbeat for the current epoch, only if it is missing (--broadcast to send).
#               --loop keeps running (one check per minute); this is the heartbeat sender for
#               REMOTE mode. In LOCAL mode your own node sends them, nothing to run.
#   stop        stops the local node started by this script (--local mode only)
#
# Options:
#   --wallet FILE        (not needed for heartbeat/status if you give --address) CLI wallet JSON (web wallet: Settings -> Export Private Key (Advanced) ->
#                        Download CLI wallet JSON). Never printed, never sent anywhere.
#   --label LABEL        the key label inside that file, exactly as written there
#   --address sost1...   the address you expect to mine to; the script stops if the key differs
#   --remote HOST:PORT   remote node RPC (default 127.0.0.1:18232)
#   --rpc-user USER      RPC user of that node (or env SOST_RPC_USER, or the file ~/.sost/rpc.user)
#   --rpc-pass-file F    RPC password file (default ~/.sost/rpc.pass, mode 600; never on a command line)
#   --node-key-file F    node key for bind/heartbeat (default ~/.sost/node-<label>.key; one per identity)
#   --threads N          miner threads (default 4)
#   --dir PATH           folder with sost-node / sost-miner / sost-cli (default ~/sost-core/build)
#   --broadcast          really send bind / heartbeat transactions (without it: build and verify only)
#   --loop               heartbeat: keep running
#   --profile P          mainnet (default). Test networks only for developers
#   --wallet-passphrase-fd N   encrypted (v2) wallet: read the passphrase from an open descriptor instead of
#                        the terminal prompt (e.g. a password manager pipe). Never pass the passphrase itself.
#
# Encrypted (v2) wallets (sost-cli wallet-export --encrypted) are supported: the miner asks for the
# passphrase and keeps the key only in memory. 'bind' restores the key to a temporary private file for
# a few seconds (sost-cli cannot sign with a v2 file) and shreds it right after.
#
# It never prints private keys or passwords, never puts them on a command line, never creates or
# changes your wallet, and never touches other identities: everything it creates is named after
# --label (node key, heartbeat state).
# =============================================================================
set -euo pipefail

for c in curl python3 openssl shred setsid mktemp; do
  command -v "$c" >/dev/null 2>&1 || { echo "start-mining.sh needs '$c' (Ubuntu: sudo apt install -y curl python3 openssl coreutils util-linux)" >&2; exit 1; }
done

CMD="mine"
case "${1:-}" in mine|check|status|bind|heartbeat|stop) CMD="$1"; shift;; esac

WALLET=""; LABEL=""; EXPECT=""; MODE="remote"; RPC="127.0.0.1:18232"; RPC_USER="${SOST_RPC_USER:-}"
PASSFILE="$HOME/.sost/rpc.pass"; NODEKEY=""; THREADS=4; DIR="$HOME/sost-core/build"
BROADCAST=0; LOOP=0; PROFILE="mainnet"; PASSFD=""
while [ $# -gt 0 ]; do
  case "$1" in
    --wallet)        WALLET="$2"; shift 2;;
    --label)         LABEL="$2"; shift 2;;
    --address)       EXPECT="$2"; shift 2;;
    --remote)        MODE="remote"; if [ $# -ge 2 ] && [ "${2#--}" = "$2" ]; then RPC="$2"; shift; fi; shift;;
    --local)         MODE="local"; shift;;
    --rpc-user)      RPC_USER="$2"; shift 2;;
    --rpc-pass-file) PASSFILE="$2"; shift 2;;
    --node-key-file) NODEKEY="$2"; shift 2;;
    --threads)       THREADS="$2"; shift 2;;
    --dir)           DIR="$2"; shift 2;;
    --broadcast)     BROADCAST=1; shift;;
    --loop)          LOOP=1; shift;;
    --profile)       PROFILE="$2"; shift 2;;
    --wallet-passphrase-fd) PASSFD="$2"; shift 2;;
    -h|--help)       sed -n '2,46p' "$0"; exit 0;;
    *) echo "unknown option: $1 (see --help)"; exit 2;;
  esac
done

say()  { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[!]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[x]\033[0m %s\n' "$*" >&2; exit 1; }

# Jackpot V2 schedule (params.h). Overridable only for developer test networks.
JV2_START="${SOST_JV2_START:-30000}"; EPOCH_LEN="${SOST_EPOCH_LEN:-288}"
[ "$PROFILE" = mainnet ] || [ -n "${SOST_JV2_START:-}" ] || die "--profile $PROFILE needs SOST_JV2_START / SOST_EPOCH_LEN"

SOSTDIR="$HOME/.sost"; umask 077; mkdir -p "$SOSTDIR"; chmod 700 "$SOSTDIR"
PIDFILE="$SOSTDIR/node.pid"; NODELOG="$SOSTDIR/node.log"; CHAIN="$SOSTDIR/chain.json"; PORTFILE="$SOSTDIR/rpc.port"
node_running() { [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }

if [ "$CMD" = stop ]; then
  if node_running; then kill "$(cat "$PIDFILE")"; rm -f "$PIDFILE"; say "local node stopped"; else say "no local node started by this script is running"; fi
  exit 0
fi

# ------------------------------------------------------------------ binaries
for b in sost-node sost-miner sost-cli; do
  [ -x "$DIR/$b" ] || die "$DIR/$b not found. Build first: curl -fsSL https://sostcore.com/install-sost.sh -o install-sost.sh && bash install-sost.sh   (or pass --dir)"
done
GENESIS="$DIR/genesis_block.json"
if [ ! -f "$GENESIS" ]; then
  [ -f "$DIR/../genesis_block.json" ] || die "genesis_block.json not found next to $DIR"
  cp "$DIR/../genesis_block.json" "$GENESIS"
fi
CLI="$DIR/sost-cli"

# ------------------------------------------------------------------ wallet checks (nothing secret printed)
# heartbeat/status need no wallet: with --address + --label (+ node key) they run where the wallet is NOT,
# e.g. the heartbeat sender on your VPS.
if [ -z "$WALLET" ] && { [ "$CMD" = heartbeat ] || [ "$CMD" = status ]; }; then
  [[ "$EXPECT" =~ ^sost1[0-9a-f]{40}$ ]] && [ -n "$LABEL" ] || die "$CMD without --wallet needs --address sost1... and --label"
  case "$LABEL" in *[!A-Za-z0-9_.-]*) die "the label may contain only letters, digits, '_', '-', '.'";; esac
  ADDR="$EXPECT"; NOWALLET=1
else NOWALLET=0; fi
if [ "$NOWALLET" = 0 ]; then
[ -n "$WALLET" ] && [ -n "$LABEL" ] || die "give your mining wallet and its label: --wallet <file> --label <label>   (see --help)"
[ -f "$WALLET" ] || die "wallet file not found: $WALLET"
case "$(readlink -f "$WALLET")" in
  /mnt/[a-z]/*) die "the wallet is on the Windows drive ($WALLET). Move it into Linux first:
      mv \"$WALLET\" ~/.sost/mining-wallet.json && chmod 600 ~/.sost/mining-wallet.json
    then delete any other copy from Windows (Downloads, Recycle Bin, OneDrive).";;
esac
[ "$(stat -c %a "$WALLET")" = 600 ] || { chmod 600 "$WALLET"; say "wallet file permissions set to 600"; }
case "$LABEL" in *[!A-Za-z0-9_.-]*) die "the label may contain only letters, digits, '_', '-', '.'";; esac
[ -n "$NODEKEY" ] || NODEKEY="$SOSTDIR/node-$LABEL.key"
HBSTATE="$SOSTDIR/heartbeat-$LABEL.state"

ENC=$(python3 -I -c 'import json,sys
try: d=json.load(open(sys.argv[1]))
except Exception: print("bad"); sys.exit()
print("v2" if d.get("encrypted") else "v1")' "$WALLET")
[ "$ENC" != bad ] || die "cannot read $WALLET as a CLI wallet JSON"
if [ "$ENC" = v2 ]; then
  # encrypted: only the address list is public; the key and its label are checked by sost-miner itself
  # when it decrypts the file (wrong label or a different address -> it refuses to start)
  [[ "$EXPECT" =~ ^sost1[0-9a-f]{40}$ ]] || die "with an encrypted wallet give the address you expect: --address sost1..."
  python3 -I -c 'import json,sys; sys.exit(0 if sys.argv[2] in json.load(open(sys.argv[1])).get("addresses",[]) else 1)' "$WALLET" "$EXPECT" \
    || die "$EXPECT is not one of the addresses in this encrypted wallet"
  ADDR="$EXPECT"
  say "encrypted wallet (v2): contains $ADDR. The miner will ask for the passphrase and check the label '$LABEL'"
else
# 1) public fields stored in the file (the private key is never read into this shell)
read -r NLAB STORED_ADDR STORED_PUB < <(python3 -I - "$WALLET" "$LABEL" <<'PY'
import json, sys
d = json.load(open(sys.argv[1])); keys = [k for k in d.get("keys", []) if k.get("label") == sys.argv[2]]
print(len(keys), (keys[0].get("address") or "-") if keys else "-", (keys[0].get("pubkey") or "-") if keys else "-")
PY
) || die "cannot read $WALLET as a CLI wallet JSON"
if [ "$NLAB" != 1 ]; then
  labels=$(python3 -I -c 'import json,sys; print(", ".join(repr(k.get("label","")) for k in json.load(open(sys.argv[1])).get("keys",[])))' "$WALLET")
  [ "$NLAB" = 0 ] && die "no key labelled '$LABEL' in this wallet. Labels found: $labels"
  die "$NLAB keys share the label '$LABEL'; the miner needs exactly one"
fi
# 2) address derived from the private key by sost-cli (offline: --rpc to a closed port)
ADDR=$("$CLI" --wallet "$WALLET" --rpc 127.0.0.1:9 listaddresses 2>/dev/null \
       | awk -v l="[$LABEL]" 'index($0,l){ if (match($0,/sost1[0-9a-f]{40}/)) { print substr($0,RSTART,RLENGTH); exit } }')
[ -n "$ADDR" ] || die "sost-cli could not derive an address for label '$LABEL'"
# 3) stored address and stored public key must match the key
[ "$STORED_ADDR" = - ] || [ "$STORED_ADDR" = "$ADDR" ] || die "the address written in the file does not match its private key — do not use this file"
if [ "$STORED_PUB" != - ]; then
  PKH=$(printf '%s' "$STORED_PUB" | xxd -r -p | openssl dgst -sha256 -binary | openssl dgst -provider legacy -provider default -ripemd160 2>/dev/null | awk '{print $NF}')
  if [ -n "$PKH" ]; then [ "sost1$PKH" = "$ADDR" ] || die "the public key written in the file does not match its private key — do not use this file"
  else warn "openssl has no RIPEMD-160 here; public-key field not checked (address check done)"; fi
fi
[ -z "$EXPECT" ] || [ "$EXPECT" = "$ADDR" ] || die "this key mines to $ADDR, not to $EXPECT"
say "wallet OK: label '$LABEL' -> $ADDR (key, public key and address match)"
warn "this wallet file is NOT encrypted. Recommended: sost-cli --wallet $WALLET wallet-export --encrypted --output <file.v2.json>, test the restore, then mine with the encrypted file"
fi
fi
[ -n "$NODEKEY" ] || NODEKEY="$SOSTDIR/node-$LABEL.key"
HBSTATE="$SOSTDIR/heartbeat-$LABEL.state"

# ------------------------------------------------------------------ RPC
rpc() {  # password read from the file by curl, never on a command line
  curl -s -m 20 -K <(printf 'user = "%s:%s"\n' "$RPC_USER" "$(cat "$PASSFILE")") -H 'Content-Type: application/json' \
       -d "{\"jsonrpc\":\"1.0\",\"id\":1,\"method\":\"$1\",\"params\":${2:-[]}}" "http://$RPC/" || true
}
res() { python3 -I -c 'import json,sys
try: r=json.load(sys.stdin)
except Exception: print("__noanswer__"); sys.exit()
v=r.get("result") if r.get("error") in (None,"") else None
print("__error__ "+json.dumps(r.get("error")) if v is None else (v if not isinstance(v,(dict,list)) else json.dumps(v)))'; }
field() { python3 -I -c 'import json,sys
try: print(json.loads(sys.stdin.read()).get(sys.argv[1]))
except Exception: print("")' "$1"; }
public_height() { curl -s -m 15 -H 'Content-Type: application/json' -d '{"method":"getblockcount","params":[],"id":1}' https://sostcore.com/rpc/public | res || true; }

if [ -z "$RPC_USER" ] && [ -s "$SOSTDIR/rpc.user" ]; then RPC_USER=$(cat "$SOSTDIR/rpc.user"); fi

start_local_node() {
  local port extra=()
  if [ -s "$PORTFILE" ]; then port=$(cat "$PORTFILE"); else
    port=18232; while ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$port\$"; do port=$((port+10)); done
    echo "$port" > "$PORTFILE"
    [ "$port" = 18232 ] || warn "port 18232 is in use here (another node or an SSH tunnel); your local node uses $port"
  fi
  RPC="127.0.0.1:$port"
  [ -f "$NODEKEY" ] && extra=(--node-key-file "$NODEKEY")
  node_running && { say "local node already running (pid $(cat "$PIDFILE"), RPC $RPC)"; return; }
  say "starting your local node in the background (log: $NODELOG)"
  ( cd "$SOSTDIR" && exec setsid nohup "$DIR/sost-node" --genesis "$GENESIS" --chain "$CHAIN" --rpc-port "$port" \
      --rpc-user "$RPC_USER" --rpc-pass-file "$PASSFILE" --profile "$PROFILE" --p2p-enc on "${extra[@]}" \
      >> "$NODELOG" 2>&1 < /dev/null ) &
  echo $! > "$PIDFILE"; disown
  for _ in $(seq 1 30); do [ "$(rpc getblockcount | res)" != __noanswer__ ] && return; sleep 2; done
  die "the local node did not answer; see the end of $NODELOG"
}

if [ "$MODE" = local ]; then
  [ -n "$RPC_USER" ] || { RPC_USER=sostminer; echo "$RPC_USER" > "$SOSTDIR/rpc.user"; }
  [ -s "$PASSFILE" ] || { openssl rand -base64 30 > "$PASSFILE"; chmod 600 "$PASSFILE"; say "created your private RPC password file $PASSFILE"; }
  [ "$CMD" = check ] || start_local_node
else
  [ -n "$RPC_USER" ] || die "remote mode needs the RPC user of that node: --rpc-user <user> (or export SOST_RPC_USER)"
  [ -s "$PASSFILE" ] || die "remote mode needs the RPC password of that node in $PASSFILE (mode 600)"
fi
[ "$(stat -c %a "$PASSFILE")" = 600 ] || chmod 600 "$PASSFILE"

H=$(rpc getblockcount | res)
case "$H" in
  __noanswer__) die "no answer from the node at $RPC. Remote mode: is the SSH tunnel up? No VPS: use --local";;
  __error__*|"") die "the node at $RPC refused the request (wrong RPC user/password?)";;
esac
# read-only calls work without a password, so prove the credentials with an authenticated call that
# changes nothing: an empty transaction is refused AFTER the password check (401 = wrong user/password)
AUTH=$(curl -s -m 20 -o /dev/null -w '%{http_code}' -K <(printf 'user = "%s:%s"\n' "$RPC_USER" "$(cat "$PASSFILE")") \
       -H 'Content-Type: application/json' -d '{"method":"sendrawtransaction","params":["00"],"id":1}' "http://$RPC/" || true)
[ "$AUTH" != 401 ] || die "the node at $RPC rejects this RPC user/password (401): the miner could not submit blocks"
say "node at $RPC answers ($MODE mode), height $H, RPC credentials accepted"

eligibility() {
  rpc checkhistoricaljackpoteligibility "[\"$ADDR\"]" | python3 -I -c 'import json,sys
try: r=json.load(sys.stdin).get("result") or {}
except Exception: r={}
if not r: print("   (eligibility not available from this node)"); sys.exit()
print("   blocks mined in window :", r.get("pow_blocks"), "(need", str(r.get("pow_minimum"))+")")
print("   NODE_BIND active       :", r.get("node_bound"))
print("   heartbeats             :", r.get("heartbeats_valid"), "(need", str(r.get("heartbeats_required"))+")")
print("   Jackpot V2 eligible    :", r.get("eligible"), "  reasons:", ", ".join(r.get("reasons") or []) or "-")'
}

case "$CMD" in
# ------------------------------------------------------------------ check / status
check)  say "check finished: nothing was started or sent"; exit 0;;
status) say "height: node $H / public network $(public_height)"; eligibility; exit 0;;

# ------------------------------------------------------------------ bind
bind)
  if [ ! -f "$NODEKEY" ]; then
    openssl rand -hex 32 > "$NODEKEY"; chmod 600 "$NODEKEY"
    say "created a NEW node key for '$LABEL': $NODEKEY (secret, back it up; it is not your wallet key)"
  fi
  [ "$(stat -c %a "$NODEKEY")" = 600 ] || chmod 600 "$NODEKEY"
  SIGNW="$WALLET"; TMPW=""
  if [ "$ENC" = v2 ]; then   # sost-cli signs only with a v1 file: restore to a private temp file, shred after
    # a run killed with SIGKILL cannot clean up: remove any leftover first
    for d in "$SOSTDIR"/bind.*; do [ -d "$d" ] || continue; shred -u "$d"/* 2>/dev/null; rmdir "$d" 2>/dev/null; warn "removed a leftover temporary restore ($d)"; done
    TMPD=$(mktemp -d "$SOSTDIR/bind.XXXXXX"); TMPW="$TMPD/w.json"
    cleanup_tmp() { [ -n "${TMPW:-}" ] && shred -u "$TMPW" 2>/dev/null; [ -n "${TMPD:-}" ] && rmdir "$TMPD" 2>/dev/null; true; }
    trap cleanup_tmp EXIT; trap 'cleanup_tmp; exit 130' INT TERM HUP
    "$CLI" --wallet "$TMPW" --rpc 127.0.0.1:9 newwallet >/dev/null 2>&1 || die "cannot create the temporary wallet"
    if [ -n "$PASSFD" ]; then "$CLI" --wallet "$TMPW" --rpc 127.0.0.1:9 wallet-import --encrypted --input "$WALLET" --passphrase-fd "$PASSFD" >/dev/null 2>&1
    else "$CLI" --wallet "$TMPW" --rpc 127.0.0.1:9 wallet-import --encrypted --input "$WALLET" > /dev/null; fi || die "cannot decrypt $WALLET (wrong passphrase?)"
    SIGNW="$TMPW"
  fi
  HEX=$("$CLI" --wallet "$SIGNW" --rpc 127.0.0.1:9 --mining-key-label "$LABEL" createnodebind 1 --node-key-file "$NODEKEY" 2>/dev/null) \
    || die "createnodebind failed (is the label '$LABEL' exactly right?)"
  [ -z "$TMPW" ] || { shred -u "$TMPW"; rmdir "$TMPD"; TMPW=""; say "temporary decrypted copy shredded"; }
  say "NODE_BIND built for $ADDR with node key $NODEKEY (${#HEX} hex chars)"
  if [ "$(rpc checkhistoricaljackpoteligibility "[\"$ADDR\"]" | res | field node_bound)" = True ]; then
    warn "$ADDR already has an active NODE_BIND. A new one needs a higher sequence number; nothing sent."; exit 0
  fi
  if [ "$BROADCAST" != 1 ]; then say "not sent (dry run). Add --broadcast to send it."; exit 0; fi
  R=$(rpc sendrawtransaction "[\"$HEX\"]" | res)
  case "$R" in __*) die "the node did not accept the bind: $R";; esac
  say "NODE_BIND sent, txid $R. It is active once it is in a block."
  if [ "$MODE" = local ]; then
    say "restarting your local node with the node key so it sends the heartbeats itself"
    kill "$(cat "$PIDFILE")"; rm -f "$PIDFILE"; sleep 3; start_local_node
  else
    say "remote mode: run the heartbeat sender for this identity:  bash $0 heartbeat --loop --broadcast --wallet $WALLET --label $LABEL --remote $RPC"
  fi
  exit 0;;

# ------------------------------------------------------------------ heartbeat (sender for remote mode)
heartbeat)
  [ -f "$NODEKEY" ] || die "no node key for '$LABEL' ($NODEKEY). Run the bind first."
  # sost-cli loads a wallet before any command, but a heartbeat is signed only with the node key:
  # give it an empty wallet (no keys) so the sender works on a machine without any wallet file.
  HBWALLET="$SOSTDIR/heartbeat-empty-wallet.json"
  [ -f "$HBWALLET" ] || { printf '{"keys":[],"utxos":[],"version":1}\n' > "$HBWALLET"; chmod 600 "$HBWALLET"; }
  hb_tick() {
    local h spend epoch into ref tip st_epoch st_txid hex r
    h=$(rpc getblockcount | res); case "$h" in __*|"") warn "node not answering; retry later"; return;; esac
    spend=$((h + 1))
    [ "$spend" -ge "$JV2_START" ] || { say "heartbeats start at block $JV2_START"; return; }
    epoch=$(( (spend - JV2_START) / EPOCH_LEN )); into=$(( spend - JV2_START - epoch * EPOCH_LEN ))
    if [ "$EPOCH_LEN" -gt 8 ] && [ "$into" -gt $((EPOCH_LEN - 4)) ]; then return; fi   # too close to the epoch end
    [ "$(rpc checkhistoricaljackpoteligibility "[\"$ADDR\"]" | res | field node_bound)" = True ] \
      || { warn "$ADDR has no active NODE_BIND yet; no heartbeat"; return; }
    read -r st_epoch st_txid < "$HBSTATE" 2>/dev/null || { st_epoch=-1; st_txid=-; }
    if [ "$st_epoch" = "$epoch" ]; then   # sent before: still in the mempool or in the chain?
      r=$(rpc getrawtransaction "[\"$st_txid\"]" | res)
      case "$r" in __*) warn "heartbeat of epoch $epoch is gone (reorg?); sending it again";; *) return;; esac
    elif [ "$st_epoch" = "$epoch-onchain" ]; then return
    fi
    ref=$(( JV2_START + epoch * EPOCH_LEN - 1 ))
    tip=$(rpc getblockhash "[$ref]" | res); [[ "$tip" =~ ^[0-9a-f]{64}$ ]] || { warn "no hash for block $ref"; return; }
    hex=$("$CLI" --wallet "$HBWALLET" nodeheartbeat --node-key-file "$NODEKEY" "$epoch" "$tip" 2>/dev/null) || { warn "nodeheartbeat failed"; return; }
    if [ "$BROADCAST" != 1 ]; then say "epoch $epoch: heartbeat built (${#hex} hex chars), not sent (dry run; add --broadcast)"; return; fi
    r=$(rpc sendrawtransaction "[\"$hex\"]" | res)
    case "$r" in
      *heartbeat_already_on_chain*) echo "$epoch-onchain -" > "$HBSTATE"; say "epoch $epoch: heartbeat already in the chain";;
      __*) warn "epoch $epoch: heartbeat not accepted: $r";;
      *)   echo "$epoch $r" > "$HBSTATE"; say "epoch $epoch: heartbeat sent, txid $r";;
    esac
  }
  if [ "$LOOP" = 1 ]; then
    say "heartbeat sender for '$LABEL' running (one check per minute; Ctrl+C to stop)"
    while :; do hb_tick; sleep "${SOST_HB_INTERVAL:-60}"; done
  else hb_tick; fi
  exit 0;;
esac

# ------------------------------------------------------------------ mine
if [ "$MODE" = local ]; then
  while :; do
    mh=$(rpc getblockcount | res); nh=$(public_height)
    if [[ "$mh" =~ ^[0-9]+$ ]] && [[ "$nh" =~ ^[0-9]+$ ]] && [ "$mh" -ge $((nh - 1)) ]; then say "local node synced at $mh"; break; fi
    printf '\r    syncing: %s / %s blocks (first sync 1-2 h; Ctrl+C is safe, the node keeps going) ' "$mh" "$nh"
    sleep 30
  done
fi
say "mining to $ADDR with $THREADS threads through $RPC (Ctrl+C stops the miner only)"
PFD=(); [ -z "$PASSFD" ] || PFD=(--wallet-passphrase-fd "$PASSFD")
exec "$DIR/sost-miner" --wallet "$WALLET" "${PFD[@]}" --mining-key-label "$LABEL" --address "$ADDR" --genesis "$GENESIS" \
    --rpc "$RPC" --rpc-user "$RPC_USER" --rpc-pass-file "$PASSFILE" \
    --blocks 999999 --realtime --profile "$PROFILE" --threads "$THREADS"
