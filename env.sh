if [ ! -f package.json ] || [ ! -d src ]; then
  echo "source env.sh from the repository root" >&2
  return 1
fi
export P2_ROOT="$PWD" TMPDIR="$PWD/.tmp" XDG_CACHE_HOME="$PWD/.cache"
export npm_config_cache="$PWD/.cache/npm" MPLCONFIGDIR="$PWD/.cache/matplotlib"
mkdir -p "$TMPDIR" "$XDG_CACHE_HOME" "$npm_config_cache" "$MPLCONFIGDIR"
