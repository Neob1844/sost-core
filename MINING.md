# SOST Mining Guide — From Zero to First Block

Production release: **V30000 FINAL.1** (tag `v30000-final.1`, commit `59a4e666`). Build from the release
tag, not from `main` (`main` is the development branch). The step-by-step web version of this guide is
<https://sostcore.com/sost-mine.html>.

## Start here

Build once (step 1; binaries in `~/sost-core/build`). Every command can be pasted as is from any folder;
replace `MY_LABEL`, `sost1...`, `RPCUSER`, `USER@VPS_IP`. Rewards today: 50 % miner / 50 % DTD lottery. V17 is not active.

```bash
# 0) helper script (short: read it)
curl -fsSL https://sostcore.com/start-mining.sh -o ~/start-mining.sh && less ~/start-mining.sh

# 1) NEW mining wallet, encrypted. The [ -e ] test stops you from overwriting an existing wallet.
umask 077; mkdir -p ~/.sost
[ -e ~/.sost/mining.json ] && echo "STOP: ~/.sost/mining.json exists, pick another name" \
  || ~/sost-core/build/sost-cli --wallet ~/.sost/mining.json newwallet
~/sost-core/build/sost-cli --wallet ~/.sost/mining.json getnewaddress MY_LABEL     # prints your sost1... address
~/sost-core/build/sost-cli --wallet ~/.sost/mining.json wallet-export --encrypted --output ~/.sost/mining.v2.json
# test the restore once (see "Wallet encryption"), copy mining.v2.json to a second device, then: shred -u ~/.sost/mining.json

# Path A - full node operator: node + miner on this machine (node in the background, mining after sync)
bash ~/start-mining.sh --local --wallet ~/.sost/mining.v2.json --label MY_LABEL --address sost1...

# Path B - miner connected to a node you already run (VPS)
ssh -N -L 18232:127.0.0.1:18232 USER@VPS_IP              # terminal 1: tunnel (autossh reconnects)
( umask 077; read -rsp 'RPC password of the VPS node: ' P; printf '%s\n' "$P" > ~/.sost/rpc.pass ); echo
bash ~/start-mining.sh check --wallet ~/.sost/mining.v2.json --label MY_LABEL --address sost1... --rpc-user RPCUSER
bash ~/start-mining.sh       --wallet ~/.sost/mining.v2.json --label MY_LABEL --address sost1... --rpc-user RPCUSER
```

> **10 minutes is the time to get the miner running, not to find a block.** The network makes a block about every 10 minutes; your first block depends on your share of the network hashrate and can take hours or days, with no guarantee. Rewards can be spent after 1,000 confirmations.

## Stop and resume

- Stop the miner with `Ctrl-C`. A node started by `start-mining.sh --local` keeps running in the background: `bash ~/start-mining.sh stop`. A heartbeat sender (`heartbeat --loop`) stops with `Ctrl-C`.
- Resume by running the same command again. The node continues from the chain saved on disk (`--chain`) and downloads only the missing blocks; the miner starts from the current tip. Stopping never loses mined coins.

## Requirements

- **OS:** Ubuntu 22.04 or 24.04 (other Debian-family distros likely work; Windows via WSL2)
- **RAM:** minimum 8 GB free for the miner (4 GB dataset + 4 GB scratchpad, shared by all its threads), i.e. a machine with 12 GB or more; 16 GB total recommended. A node without a miner needs under 1 GB
- **CPU:** any modern multi-core CPU (the reference miner is CPU-oriented)
- **Disk:** miner only (node elsewhere) about 2 GB for source + build; own full node 5 GB minimum (chain file about 0.6 GB and growing), 20 GB recommended
- **Network:** outbound TCP to port 19333

## Step 1: Install dependencies and build the release

```bash
sudo apt update
sudo apt install -y build-essential cmake git libssl-dev libsecp256k1-dev
git clone https://github.com/Neob1844/sost-core.git
cd sost-core
git checkout v30000-final.1
mkdir -p build && cd build
cmake .. -DCMAKE_BUILD_TYPE=Release
cmake --build . -j"$(nproc)" --target sost-node sost-miner sost-cli
cp ../genesis_block.json .          # node and miner read it from the folder they run in
sha256sum sost-node sost-miner sost-cli
```

Compare the three hashes with `SHA256SUMS` of the release
(<https://github.com/Neob1844/sost-core/releases/tag/v30000-final.1>); a build of the tag on Ubuntu 22.04
reproduces them exactly. All commands below run from `sost-core/build`.

## Step 2: Create a dedicated mining wallet

Since block 7,100 every block must be signed by the miner (SbPoW). **The reward always goes to the address of
the key that signs the block**, so the miner needs that private key: an address alone is not enough, and you
cannot mine "into" an address of another wallet by typing it.

```bash
cd ~/sost-core/build
umask 077
[ -e miner-wallet.json ] && echo "STOP: miner-wallet.json exists (newwallet would overwrite it)" \
  || ./sost-cli --wallet miner-wallet.json newwallet
./sost-cli --wallet miner-wallet.json getnewaddress mining     # "mining" is the label the miner will use
./sost-cli --wallet miner-wallet.json listaddresses
chmod 600 miner-wallet.json
./sost-cli --wallet miner-wallet.json wallet-export --encrypted --output miner-wallet-backup.enc
```

The wallet file is not encrypted: keep it mode 600, use it only for mining, move matured rewards to your main
address, and store the encrypted backup somewhere else.

## Step 3: RPC credentials (yours, not a SOST-wide password)

```bash
mkdir -p ~/.sost && umask 077
openssl rand -base64 30 > ~/.sost/rpc.pass
chmod 600 ~/.sost/rpc.pass
export SOST_RPC_USER="sostminer"    # run this export again in every new terminal
```

The password lives in a mode-600 file and never on a command line (anything on a command line is visible
through `ps`).

## Step 4: Start the node (terminal 1)

```bash
./sost-node --genesis genesis_block.json --chain chain.json \
    --rpc-user "$SOST_RPC_USER" --rpc-pass-file ~/.sost/rpc.pass \
    --profile mainnet --p2p-enc on
```

The node finds peers through `seed.sostcore.com`, downloads and validates the chain from genesis (one to two
hours on a typical PC) and listens on P2P 19333 and RPC 127.0.0.1:18232. `--chain chain.json` keeps the chain
on disk across restarts. **Start the miner only when your height matches the
[Explorer](https://sostcore.com/sost-explorer.html):**

```bash
curl -s -K <(printf 'user = "%s:%s"\n' "$SOST_RPC_USER" "$(cat ~/.sost/rpc.pass)") \
    -d '{"method":"getblockcount","params":[],"id":1}' http://127.0.0.1:18232/
# (the -K <(printf ...) form keeps the password out of the process list)
```

If port 18232 is already taken on your machine (another node, or an SSH tunnel), start the node with
`--rpc-port 18242` and use `127.0.0.1:18242` everywhere below.

## Step 5: Start mining (terminal 2)

```bash
cd ~/sost-core/build
export SOST_RPC_USER="sostminer"    # same name as terminal 1
./sost-miner --wallet miner-wallet.json --mining-key-label mining \
    --genesis genesis_block.json \
    --rpc 127.0.0.1:18232 --rpc-user "$SOST_RPC_USER" --rpc-pass-file ~/.sost/rpc.pass \
    --blocks 999999 --realtime --profile mainnet --threads 8
```

Expected startup lines:

```
SbPoW signing key: label='mining' (loaded from miner-wallet.json)
Miner address: sost1...   (derived from wallet key)
```

`--threads` is a tuning knob: ConvergenceX is memory-bandwidth bound, so more threads is not automatically
faster. Start at 8 (2–4 on a laptop) and keep the setting with the best `stable/s` in the miner log. Do not
pass `--address` instead of `--wallet` + `--mining-key-label`: blocks without a valid signature are rejected.

## Step 6: Balance and sending

```bash
cd ~/sost-core/build
./sost-cli --wallet miner-wallet.json --rpc 127.0.0.1:18232 \
    --rpc-user "$SOST_RPC_USER" --rpc-pass-file ~/.sost/rpc.pass getbalance
```

Mined coins (coinbase) can be spent after **1,000 blocks** (about one week at 10 minutes per block).

```bash
./sost-cli --wallet miner-wallet.json --rpc 127.0.0.1:18232 \
    --rpc-user "$SOST_RPC_USER" --rpc-pass-file ~/.sost/rpc.pass \
    send sost1DESTINATION_ADDRESS 10.0
```

Fees are calculated automatically. The network confirms the transaction in a following block; you do not
need to mine it yourself.

## Step 7 (optional): NODE_BIND and heartbeats — Jackpot V2 only

Step by step for both setups (own node, or remote node / VPS): <https://sostcore.com/sost-mine.html#node-bind>.

Not needed to mine or for the normal DTD. The Jackpot V2 draw requires **all** of: at least 3 blocks mined by
your address in the last 2,016 blocks, an active NODE_BIND, and heartbeats in 3 of the last 4 epochs
(epoch = 288 blocks, about 48 h).

```bash
# own node (Path A): build + send the bind, the script restarts your node with the node key (it then sends heartbeats)
bash ~/start-mining.sh bind --local --broadcast --wallet ~/.sost/mining.v2.json --label MY_LABEL --address sost1...

# remote node / VPS (Path B): bind from the mining PC, then copy ONLY the node key to the VPS (never the wallet)
bash ~/start-mining.sh bind --broadcast --wallet ~/.sost/mining.v2.json --label MY_LABEL --address sost1... --rpc-user RPCUSER
ssh USER@VPS_IP 'umask 077; mkdir -p ~/.sost'
scp ~/.sost/node-MY_LABEL.key USER@VPS_IP:.sost/ && ssh USER@VPS_IP 'chmod 600 ~/.sost/node-MY_LABEL.key'
# on the VPS (its RPC password in ~/.sost/rpc.pass): the heartbeat sender, no wallet needed; keep it in tmux/systemd
bash ~/start-mining.sh heartbeat --loop --broadcast --address sost1... --label MY_LABEL --rpc-user RPCUSER --dir ~/sost-core/build
```

A recent heartbeat is not eligibility: at the draw you need 3 blocks in the last 2,016, an active bind and heartbeats in
3 of the last 4 completed epochs. With the sender on the VPS the mining PC can be off, but blocks older than 2,016
blocks (about 14 days) stop counting.

One node sends heartbeats for **one** node key, and a node key can be bound to **one** mining address. Two
miners sharing one node (for example over an SSH tunnel) need two node keys and two heartbeat senders —
normally each machine runs its own node with its own `--node-key-file`. A bind without heartbeats is useless.
Details: <https://sostcore.com/sost-upgrade.html> (section 7).

## Wallet encryption, decryption & secure mining

v1 wallet files (`newwallet`, the web wallet's *Download CLI wallet JSON*) hold the private keys **in clear**:
never send them to anyone, never put them in a repository, chat, e-mail, cloud or server. Encrypted (v2) files
use scrypt (N=32768, r=8, p=1) + AES-256-GCM, and `sost-miner` of v30000-final.1 mines from them directly.

```bash
# 1) encrypt (asks for a new passphrase twice), keep a copy on a second device
~/sost-core/build/sost-cli --wallet ~/.sost/mining.json wallet-export --encrypted --output ~/.sost/mining.v2.json && chmod 600 ~/.sost/mining.v2.json

# 2) restore / test the backup. wallet-import AND newwallet OVERWRITE the --wallet file without asking:
#    always restore into a new empty folder, then destroy the decrypted result
D=$(mktemp -d ~/.sost/restore.XXXXXX)
~/sost-core/build/sost-cli --wallet "$D/w.json" newwallet
~/sost-core/build/sost-cli --wallet "$D/w.json" wallet-import --encrypted --input ~/.sost/mining.v2.json
~/sost-core/build/sost-cli --wallet "$D/w.json" listaddresses
shred -u "$D/w.json"; rmdir "$D"

# 3) mine from the encrypted file (asks for the passphrase; key only in memory)
~/sost-core/build/sost-miner --wallet ~/.sost/mining.v2.json --mining-key-label MY_LABEL --address sost1... ...
```

Unattended starts: `--wallet-passphrase-fd N` or `--wallet-passphrase-file F` (mode 600); never the passphrase
as an argument. The label must match the file exactly. Signing with `sost-cli` (`send`, `createnodebind`) needs
a temporary restore as in step 2 (`start-mining.sh bind` does it and shreds the copy).

## RPC credentials vs. wallet passphrase

| | What it is | Where |
|---|---|---|
| RPC username | who may talk to the node | `--rpc-user` of the node |
| RPC password | authenticates miner/CLI to the node | mode-600 file, `--rpc-pass-file` |
| Wallet passphrase | decrypts your key to sign SbPoW blocks | only in your head / password manager |

RPC credentials cannot decrypt a wallet or sign blocks. `sost-miner` never creates them. `start-mining.sh --local`
creates `~/.sost/rpc.pass` (openssl rand, mode 600, user `sostminer`) only if missing and reuses it afterwards.
With a remote node / VPS nothing is generated: use that node's user and password over an SSH tunnel
(`ssh -N -L 18232:127.0.0.1:18232 you@vps`). Read-only RPC calls work without a password, so use
`start-mining.sh check` to prove the credentials. Only an encrypted wallet asks for something at each start.

*Resumen en español:* el usuario y la contraseña RPC sirven para hablar con el nodo; la contraseña de la cartera
descifra la clave para firmar bloques. Son secretos distintos. `wallet-import` y `newwallet` sobrescriben sin
preguntar: restaura siempre en una carpeta nueva y destruye el resultado. Mina con el fichero cifrado.

## Network parameters

| Parameter | Value |
|-----------|-------|
| Algorithm | ConvergenceX (memory-hard, ~8 GB, CPU-oriented) |
| Block time | 10 minutes target |
| Initial reward | 7.85100863 SOST |
| Coinbase split | 50% miner / 50% DTD since block #25,000 (50% miner / 25% Gold Vault / 25% PoPC Pool for blocks 0–24,999) |
| Coinbase maturity | 1,000 blocks |
| Max supply | 4,669,201.54789641 SOST |
| Min relay fee | Dynamic relay floor, base 10 stocks/byte since block 15,000 (mempool policy) |
| P2P port | 19333 |
| RPC port | 18232 (127.0.0.1 only by default) |

## Troubleshooting

- **`Error: cannot load genesis`:** run `cp ../genesis_block.json .` in `build/`, or pass `--genesis ../genesis_block.json`.
- **`401` / "the node refused the credentials":** user or password differ between node and miner, or the second
  terminal lost `SOST_RPC_USER` — export it again. Also check that nothing else owns port 18232 (`ss -tlnp | grep 18232`).
- **`--wallet requires --mining-key-label`:** pass the label you used with `getnewaddress`, character for character.
- **Miner seems stuck:** normal; each attempt runs 100,000 sequential rounds over ~8 GB of memory. Solo mining is high variance.
- **"insufficient mature balance":** coinbase rewards need 1,000 blocks before they can be spent.
- **No peers:** allow outbound TCP 19333; `--connect seed.sostcore.com:19333` forces the seed node.

## Links

- Website: <https://sostcore.com>
- Mining guide (web): <https://sostcore.com/sost-mine.html>
- Explorer: <https://sostcore.com/sost-explorer.html>
- Whitepaper: <https://sostcore.com/sost-whitepaper.html>
- GitHub: <https://github.com/Neob1844/sost-core>
