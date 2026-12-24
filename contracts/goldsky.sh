#!/usr/bin/env bash
set -euo pipefail
export HOME="$PWD/.local"
export PATH="$HOME/bin:$PATH"
export GOLDSKY_TELEMETRY_DISABLED=1
exec "$HOME/bin/goldsky" "$@"
