#!/usr/bin/env bash
# Use --watch to repeat every fifteen minutes on an operator machine.
set -eu -o pipefail
cd "$(dirname "$0")/../.."
export UNDERFLOW_ORIGIN="${UNDERFLOW_ORIGIN:-https://underflow-g9jg.onrender.com}"
check(){
  date -u
  bash contracts/goldsky.sh turbo list | grep -E 'underflow-bsc-testnet[[:space:]]+[^ ]+[[:space:]]+Running' || return 1
  node --env-file=.env.local --experimental-strip-types contracts/p1/replay.mjs || return 1
  node contracts/check-dashboard.mjs || return 1
  node contracts/check-launch-index.mjs || return 1
}
while true; do
  status=0
  check || { echo "Underflow index check failed" >&2; status=1; }
  [[ "${1:-}" == --watch ]] || exit "$status"
  sleep 900
done
