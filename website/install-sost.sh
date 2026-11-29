#!/usr/bin/env bash
#
# install-sost.sh — bootstrap a SOST node + miner build from source.
#
# What it does:
#   1. Verifies it is running on a Debian/Ubuntu-family system.
#   2. Installs build dependencies (build-essential, cmake, git, libssl,
#      libsecp256k1) using apt — and only if they are missing.
#   3. Clones https://github.com/Neob1844/sost-core (or runs git pull
#      if the repository already exists) into ~/sost-core.
#   4. Builds the binaries in ~/sost-core/build using cmake + make.
#   5. Prints next steps. Does NOT create a wallet, does NOT start the
#      node, does NOT start the miner. The user must do that with their
#      own SOST address.
#
# Safety:
#   - This script never asks for, reads, or writes private keys, seed
#     phrases or wallet files.
#   - This script never uploads anything.
#   - This script is idempotent: re-running it after success just
#     pulls latest and rebuilds.
#   - This script never runs `rm -rf` on system paths. The only delete
#     it can do is `rm -f install-sost.sh` at the very end if invoked
#     through curl|bash, and only the script that downloaded itself.
#
# Advanced users should inspect this file before running it. To do so:
#
#   curl -fsSL https://sostcore.com/install-sost.sh -o install-sost.sh
#   less install-sost.sh
#   bash install-sost.sh

set -euo pipefail

REPO_URL="${SOST_REPO_URL:-https://github.com/Neob1844/sost-core.git}"
INSTALL_DIR="${SOST_INSTALL_DIR:-$HOME/sost-core}"
BUILD_TYPE="${SOST_BUILD_TYPE:-Release}"
# Production release to build. main is the development branch, not the audited release.
RELEASE_TAG="${SOST_RELEASE_TAG:-v30000-final.1}"

C_RED=$'\033[0;31m'
C_GRN=$'\033[0;32m'
C_YEL=$'\033[0;33m'
C_DIM=$'\033[0;90m'
C_BOLD=$'\033[1m'
C_OFF=$'\033[0m'

step() { printf '\n%s==> %s%s\n' "$C_BOLD" "$1" "$C_OFF"; }
info() { printf '   %s%s%s\n' "$C_DIM" "$1" "$C_OFF"; }
warn() { printf '%s   ! %s%s\n' "$C_YEL" "$1" "$C_OFF"; }
ok()   { printf '%s   ok %s%s\n' "$C_GRN" "$1" "$C_OFF"; }
die()  { printf '%s   x %s%s\n' "$C_RED" "$1" "$C_OFF" >&2; exit 1; }

# ---------------------------------------------------------------- preflight

step "preflight"
if [ "$(id -u)" -eq 0 ]; then
  warn "you are running as root. Recommended: run as a normal user with sudo when prompted."
fi

if [ ! -r /etc/os-release ]; then
  die "/etc/os-release not found — this script targets Debian/Ubuntu-family systems."
fi
. /etc/os-release
case "${ID_LIKE:-$ID}" in
  *debian*|*ubuntu*) ok "detected ${PRETTY_NAME:-$ID}";;
  *) warn "this script is tuned for Ubuntu/Debian. Detected: ${PRETTY_NAME:-$ID}. Continuing, but apt commands may fail.";;
esac

if ! command -v sudo >/dev/null 2>&1; then
  die "sudo not available. Install sudo first or run apt steps manually."
fi

# ------------------------------------------------------------ dependencies

DEPS=(build-essential cmake git pkg-config libssl-dev libsecp256k1-dev ca-certificates curl openssl python3)

step "checking build dependencies"
MISSING=()
for pkg in "${DEPS[@]}"; do
  if ! dpkg -s "$pkg" >/dev/null 2>&1; then
    MISSING+=("$pkg")
  fi
done

if [ "${#MISSING[@]}" -eq 0 ]; then
  ok "all build dependencies already installed"
else
  info "missing: ${MISSING[*]}"
  info "running: sudo apt update && sudo apt install -y ${MISSING[*]}"
  sudo apt update
  sudo apt install -y "${MISSING[@]}"
  ok "dependencies installed"
fi

# ---------------------------------------------------------------- clone / pull

step "fetching sost-core source"
if [ -d "$INSTALL_DIR/.git" ]; then
  info "repository already at $INSTALL_DIR — fetching release tags"
  git -C "$INSTALL_DIR" fetch --tags
  ok "fetched"
elif [ -e "$INSTALL_DIR" ]; then
  die "$INSTALL_DIR exists but is not a git checkout. Move it aside and re-run."
else
  info "cloning $REPO_URL into $INSTALL_DIR"
  git clone "$REPO_URL" "$INSTALL_DIR"
  ok "cloned"
fi
info "checking out release $RELEASE_TAG"
git -C "$INSTALL_DIR" checkout --quiet "$RELEASE_TAG" || die "cannot check out $RELEASE_TAG (local changes in $INSTALL_DIR?)"
ok "on $RELEASE_TAG ($(git -C "$INSTALL_DIR" rev-parse --short HEAD))"

# ---------------------------------------------------------------- build

step "building (cmake + make)"
mkdir -p "$INSTALL_DIR/build"
cd "$INSTALL_DIR/build"
if [ ! -f CMakeCache.txt ]; then
  cmake .. -DCMAKE_BUILD_TYPE="$BUILD_TYPE"
fi
cmake --build . -j"$(nproc)" --target sost-node sost-miner sost-cli
# node and miner read genesis_block.json from the folder they run in
cp -f ../genesis_block.json .
ok "build complete (genesis_block.json copied into build/)"

# ---------------------------------------------------------------- summary

cat <<EOF

${C_BOLD}SOST source built successfully.${C_OFF}

Binaries are in:
  $INSTALL_DIR/build/

Next steps (each is a separate command you run yourself):

  ${C_GRN}1. Create a wallet and label the mining key${C_OFF}
     cd $INSTALL_DIR/build
     umask 077
     ./sost-cli --wallet wallet.json newwallet
     ./sost-cli --wallet wallet.json getnewaddress "my-miner"
     chmod 600 wallet.json
     # BACK THIS FILE UP. The key in it receives every block you mine.

  ${C_GRN}2. Choose YOUR OWN RPC password${C_OFF} (it is not a SOST-wide password)
     mkdir -p ~/.sost && umask 077
     openssl rand -base64 30 > ~/.sost/rpc.pass
     chmod 600 ~/.sost/rpc.pass
     # The node and the miner both read this file. It is NOT your wallet passphrase.

  ${C_GRN}3. Start the node${C_OFF} (in its own terminal or systemd unit)
     cd $INSTALL_DIR/build
     ./sost-node --rpc-user myuser --rpc-pass-file ~/.sost/rpc.pass \\
       --genesis genesis_block.json --chain chain.json \\
       --profile mainnet --p2p-enc on

  ${C_GRN}4. Start the miner${C_OFF} (in another terminal)
     cd $INSTALL_DIR/build
     ./sost-miner \\
       --wallet wallet.json --mining-key-label "my-miner" \\
       --genesis genesis_block.json \\
       --rpc 127.0.0.1:18232 \\
       --rpc-user myuser --rpc-pass-file ~/.sost/rpc.pass \\
       --blocks 999999 --profile mainnet --realtime --threads 8
     # Start the miner only when the node height matches the Explorer.
     # --wallet + --mining-key-label select the key that SIGNS your blocks
     # (SbPoW). Do not replace them with --address: your V16 jackpot
     # eligibility and your NODE_BIND both depend on that signing identity.

Notes:
  - A receiving address alone cannot mine: rewards go to the key that
    signs the block. Use this dedicated wallet and move matured rewards
    (1,000 blocks) to your main address.
  - Compare the binaries with the release SHA256SUMS:
    https://github.com/Neob1844/sost-core/releases/tag/$RELEASE_TAG
  - Try 8 threads first (2-4 on a laptop). ConvergenceX is memory-bandwidth bound;
    more threads is not always better and can slow you down.
  - Solo mining is high variance. You may go hours without finding a
    block. That is expected behaviour, not a bug.
  - Network status: https://sostcore.com/sost-network-status.html
  - Mining guide:   https://sostcore.com/sost-mine.html
  - Why no pools:   https://sostcore.com/sost-why-no-pools.html

This script never asked for, read, or wrote any private key, seed phrase
or wallet file. You remain in control of your keys.
EOF
