#!/usr/bin/env bash
# =============================================================================
# start-mining.sh — the easy way to mine SOST (V30000 FINAL.1)
#
#   bash start-mining.sh --wallet ~/.sost/miner-wallet.json --label mining
#
# What it does, step by step (read it before running — it is short):
#   1. finds the binaries built by install-sost.sh (~/sost-core/build) and genesis_block.json
#   2. creates YOUR private RPC password (~/.sost/rpc.pass, mode 600) if you do not have one
#   3. starts your node in the background (log: ~/.sost/node.log) on a free local port
#   4. waits until your node has the same height as the public network
#   5. starts the miner in this terminal (Ctrl+C stops the miner; the node keeps running)
#
# Other commands:
#   bash start-mining.sh status --wallet W --label L    height, peers, Jackpot V2 eligibility
#   bash start-mining.sh bind   --wallet W --label L    NODE_BIND (Jackpot V2) + automatic heartbeats
#   bash start-mining.sh stop                           stops the node started by this script
#
# Options:  --threads N (default 4)   --dir PATH (default ~/sost-core/build)
#           --rpc HOST:PORT --rpc-user U   use an existing node instead of starting one (e.g. an SSH tunnel)
#           --dry-run   print the commands instead of running them
#
# It never sends your keys anywhere, never prints them, and never asks for a seed phrase. Your wallet
# file stays where it is. Private things live in ~/.sost (mode 700).
# =============================================================================
set -euo pipefail

CMD="mine"
case "${1:-}" in mine|status|bind|stop) CMD="$1"; shift;; esac

WALLET=""; LABEL=""; THREADS=4; DIR="$HOME/sost-core/build"; RPC=""; RPC_USER=""; DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --wallet)   WALLET="$2"; shift 2;;
    --label)    LABEL="$2"; shift 2;;
    --threads)  THREADS="$2"; shift 2;;
    --dir)      DIR="$2"; shift 2;;
    --rpc)      RPC="$2"; shift 2;;
    --rpc-user) RPC_USER="$2"; shift 2;;
    --dry-run)  DRY=1; shift;;
    -h|--help)  sed -n '2,30p' "$0"; exit 0;;
    *) echo "unknown option: $1 (see --help)"; exit 2;;
  esac
done

say()  { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[!]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[x]\033[0m %s\n' "$*" >&2; exit 1; }
run()  { if [ "$DRY" = 1 ]; then printf '   %q' "$@"; echo; else "$@"; fi; }

SOSTDIR="$HOME/.sost"; umask 077; mkdir -p "$SOSTDIR"; chmod 700 "$SOSTDIR"
PASSFILE="$SOSTDIR/rpc.pass"; USERFILE="$SOSTDIR/rpc.user"; PORTFILE="$SOSTDIR/rpc.port"
PIDFILE="$SOSTDIR/node.pid"; NODELOG="$SOSTDIR/node.log"; NODEKEY="$SOSTDIR/node.key"
CHAIN="$SOSTDIR/chain.json"

# ---------------------------------------------------------------- stop
node_running() { [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }
if [ "$CMD" = stop ]; then
  if node_running; then kill "$(cat "$PIDFILE")"; rm -f "$PIDFILE"; say "node stopped"; else say "no node started by this script is running"; fi
  exit 0
fi

# ---------------------------------------------------------------- 1. binaries + genesis
for b in sost-node sost-miner sost-cli; do
  [ -x "$DIR/$b" ] || die "$DIR/$b not found. Build first: curl -fsSL https://sostcore.com/install-sost.sh -o install-sost.sh && bash install-sost.sh"
done
GENESIS="$DIR/genesis_block.json"
if [ ! -f "$GENESIS" ]; then
  [ -f "$DIR/../genesis_block.json" ] || die "genesis_block.json not found next to $DIR"
  cp "$DIR/../genesis_block.json" "$GENESIS"
fi

if [ "$CMD" != stop ]; then
  [ -n "$WALLET" ] && [ -n "$LABEL" ] || die "give your mining wallet and its label: --wallet <file> --label <label>
    New wallet:   $DIR/sost-cli --wallet ~/.sost/miner-wallet.json newwallet
                  $DIR/sost-cli --wallet ~/.sost/miner-wallet.json getnewaddress mining
    Web wallet:   Settings -> Export Private Key (Advanced) -> label 'mining' -> Download CLI wallet JSON"
  [ -f "$WALLET" ] || die "wallet file not found: $WALLET"
  chmod 600 "$WALLET" 2>/dev/null || true
  ADDR=$("$DIR/sost-cli" --wallet "$WALLET" listaddresses 2>/dev/null | awk -v l="[$LABEL]" 'index($0,l){ if (match($0,/sost1[0-9a-f]{40}/)) { print substr($0,RSTART,RLENGTH); exit } }')
  [ -n "$ADDR" ] || { "$DIR/sost-cli" --wallet "$WALLET" listaddresses 2>/dev/null | grep -oE "sost1[0-9a-f]{40}.*" | sed 's/^/    /'; die "no key labelled '$LABEL' in $WALLET (labels above)"; }
  say "mining identity: $ADDR (label '$LABEL') — every block you find pays this address"
fi

# ---------------------------------------------------------------- 2. RPC credentials
[ -s "$PASSFILE" ] || { openssl rand -base64 30 > "$PASSFILE"; chmod 600 "$PASSFILE"; say "created your private RPC password: $PASSFILE"; }
if [ -z "$RPC_USER" ]; then
  [ -s "$USERFILE" ] || echo "sostminer" > "$USERFILE"
  RPC_USER=$(cat "$USERFILE")
fi
rpc() {  # rpc <method> [json-params]  — password read from the file, never on the command line
  curl -s -m 15 -K <(printf 'user = "%s:%s"\n' "$RPC_USER" "$(cat "$PASSFILE")") \
       -H 'Content-Type: application/json' \
       -d "{\"jsonrpc\":\"1.0\",\"id\":1,\"method\":\"$1\",\"params\":${2:-[]}}" "http://$RPC/" || true
}
jget() { python3 -c "import json,sys
try: d=json.load(sys.stdin); r=d.get('result'); print(r if not isinstance(r,(dict,list)) else json.dumps(r))
except Exception: print('')"; }
public_height() { curl -s -m 15 -H 'Content-Type: application/json' -d '{"method":"getblockcount","params":[],"id":1}' https://sostcore.com/rpc/public | jget || true; }

# ---------------------------------------------------------------- 3. node
port_busy() { ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$1\$"; }
start_node() {
  local port extra=()
  if [ -s "$PORTFILE" ]; then port=$(cat "$PORTFILE"); else
    port=18232; while port_busy "$port"; do port=$((port+10)); done; echo "$port" > "$PORTFILE"
    [ "$port" = 18232 ] || warn "port 18232 is taken on this machine (another node or an SSH tunnel); your node uses $port"
  fi
  RPC="127.0.0.1:$port"
  [ -f "$NODEKEY" ] && extra=(--node-key-file "$NODEKEY")
  if node_running; then say "your node is already running (pid $(cat "$PIDFILE"), RPC $RPC)"; return; fi
  say "starting your node in the background (log: $NODELOG)"
  if [ "$DRY" = 1 ]; then
    run "$DIR/sost-node" --genesis "$GENESIS" --chain "$CHAIN" --rpc-port "$port" --rpc-user "$RPC_USER" \
        --rpc-pass-file "$PASSFILE" --profile mainnet --p2p-enc on "${extra[@]}"; return
  fi
  ( cd "$SOSTDIR" && exec setsid nohup "$DIR/sost-node" --genesis "$GENESIS" --chain "$CHAIN" --rpc-port "$port" \
      --rpc-user "$RPC_USER" --rpc-pass-file "$PASSFILE" --profile mainnet --p2p-enc on "${extra[@]}" \
      >> "$NODELOG" 2>&1 < /dev/null ) &
  echo $! > "$PIDFILE"; disown
  for _ in $(seq 1 30); do [ -n "$(rpc getblockcount | jget)" ] && return; sleep 2; done
  die "the node did not answer; see the end of $NODELOG"
}
if [ -n "$RPC" ]; then
  say "using the existing node at $RPC (user '$RPC_USER', password from $PASSFILE)"
  [ "$DRY" = 1 ] || [ -n "$(rpc getblockcount | jget)" ] || die "no answer from $RPC with these credentials (401 = wrong user/password)"
else
  OWN_NODE=1; start_node
fi

# ---------------------------------------------------------------- status
eligibility() { rpc checkhistoricaljackpoteligibility "[\"$ADDR\"]" | python3 -c "import json,sys
try: r=json.load(sys.stdin).get('result') or {}
except Exception: print('   (no answer from the node yet)'); sys.exit(0)
print('   mined blocks in window :', r.get('pow_blocks'), '(need', str(r.get('pow_minimum'))+')')
print('   node bound             :', r.get('node_bound'))
print('   Jackpot V2 eligible    :', r.get('eligible'), ' reasons:', ', '.join(r.get('reasons') or []) or '-')"; }
if [ "$CMD" = status ]; then
  say "height: yours $(rpc getblockcount | jget) / network $(public_height)   peers: $(rpc getpeerinfo | python3 -c 'import json,sys; print(len(json.load(sys.stdin).get("result") or []))')"
  eligibility; exit 0
fi

# ---------------------------------------------------------------- 4. wait for sync
if [ "$DRY" != 1 ]; then
  while :; do
    mine_h=$(rpc getblockcount | jget); net_h=$(public_height)
    if [ -n "$mine_h" ] && [ -n "$net_h" ] && [ "$mine_h" -ge "$((net_h - 1))" ]; then say "synced at height $mine_h"; break; fi
    printf '\r    syncing: %s / %s blocks (first sync takes 1-2 h; Ctrl+C is safe, the node keeps going) ' "${mine_h:-?}" "${net_h:-?}"
    sleep 30
  done
fi

# ---------------------------------------------------------------- bind (Jackpot V2)
if [ "$CMD" = bind ]; then
  [ -f "$NODEKEY" ] || { openssl rand -hex 32 > "$NODEKEY"; chmod 600 "$NODEKEY"; say "created your node key: $NODEKEY (secret; back it up)"; }
  bound=$(rpc checkhistoricaljackpoteligibility "[\"$ADDR\"]" | python3 -c "import json,sys
try: print((json.load(sys.stdin).get('result') or {}).get('node_bound'))
except Exception: print('unknown')")
  if [ "$bound" = True ]; then say "$ADDR already has an active NODE_BIND"; else
    say "building the NODE_BIND (signed by your mining key and your node key)"
    HEX=$("$DIR/sost-cli" --wallet "$WALLET" --mining-key-label "$LABEL" createnodebind 1 --node-key-file "$NODEKEY")
    if [ "$DRY" = 1 ]; then echo "   (dry run: built ${#HEX} hex chars, not broadcast)"; else
      "$DIR/sost-cli" --rpc "$RPC" --rpc-user "$RPC_USER" --rpc-pass-file "$PASSFILE" sendrawtransaction "$HEX"
      say "broadcast. It needs one block to confirm; check with: bash $0 status --wallet $WALLET --label $LABEL"
    fi
  fi
  if [ "${OWN_NODE:-0}" = 1 ]; then
    say "restarting your node with the node key, so it sends one heartbeat per epoch (~48 h) by itself"
    [ "$DRY" = 1 ] || { kill "$(cat "$PIDFILE")"; rm -f "$PIDFILE"; sleep 3; start_node; }
    warn "keep this node running: heartbeats are needed in 3 of every 4 epochs. One node key = one mining address."
  else
    warn "you mine through another node ($RPC): that node cannot send heartbeats for your key."
    warn "for the heartbeats run your own node on this machine:  bash $0 bind --wallet $WALLET --label $LABEL   (without --rpc)"
  fi
  exit 0
fi

# ---------------------------------------------------------------- 5. mine
say "starting the miner with $THREADS threads (Ctrl+C to stop; on a laptop 2-4 threads and good ventilation)"
run "$DIR/sost-miner" --wallet "$WALLET" --mining-key-label "$LABEL" --genesis "$GENESIS" \
    --rpc "$RPC" --rpc-user "$RPC_USER" --rpc-pass-file "$PASSFILE" \
    --blocks 999999 --realtime --profile mainnet --threads "$THREADS"
