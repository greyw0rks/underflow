#!/usr/bin/env bash
set -eu
umask 077
export HOME="$PWD/.local"
export XDG_CONFIG_HOME="$HOME/.config"
exec "$HOME/neon/node_modules/.bin/neonctl" "$@"
