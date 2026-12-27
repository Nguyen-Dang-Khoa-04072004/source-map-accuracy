#!/usr/bin/env bash
set -Eeuo pipefail

readonly REQUIRED_NODE_VERSION="22.22.1"
readonly REQUIRED_TYPESCRIPT_VERSION="Version 7.1.2"
readonly PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

fail() {
  printf 'Error: %s\n' "$1" >&2
  exit 1
}

load_nvm() {
  if ! command -v nvm >/dev/null 2>&1; then
    local nvm_script="${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    if [[ -s "$nvm_script" ]]; then
      # nvm is a shell function, so load it into this process.
      # shellcheck source=/dev/null
      source "$nvm_script"
    fi
  fi
}

ensure_node_version() {
  load_nvm

  if ! command -v node >/dev/null 2>&1 || [[ "$(node --version 2>/dev/null || true)" != "v${REQUIRED_NODE_VERSION}" ]]; then
    if command -v nvm >/dev/null 2>&1 \
      && nvm install "$REQUIRED_NODE_VERSION" \
      && nvm use "$REQUIRED_NODE_VERSION" \
      && [[ "$(node --version 2>/dev/null || true)" == "v${REQUIRED_NODE_VERSION}" ]]; then
      return
    fi

    if [[ "${P2_NODE_BOOTSTRAPPED:-0}" == "1" ]]; then
      fail "Could not select Node.js v${REQUIRED_NODE_VERSION}, even after npm provisioning."
    fi
    command -v npm >/dev/null 2>&1 || fail "Node.js ${REQUIRED_NODE_VERSION} is required, and neither nvm nor npm is available to provision it."

    printf 'Provisioning Node.js %s with npm for this run...\n' "$REQUIRED_NODE_VERSION"
    export npm_config_cache="$PROJECT_ROOT/.cache/npm"
    mkdir -p "$npm_config_cache"
    export P2_NODE_BOOTSTRAPPED=1
    exec npm exec --yes --package="node@${REQUIRED_NODE_VERSION}" -- bash "$PROJECT_ROOT/smoke.sh"
  fi

  [[ "$(node --version)" == "v${REQUIRED_NODE_VERSION}" ]] \
    || fail "Expected Node.js v${REQUIRED_NODE_VERSION}, got $(node --version)."
  command -v npm >/dev/null 2>&1 || fail "npm is required but was not found on PATH."
}

cd "$PROJECT_ROOT"
ensure_node_version

printf '\n[1/4] Loading project environment\n'
# shellcheck source=env.sh
source "$PROJECT_ROOT/env.sh"

printf '\n[2/4] Installing locked dependencies\n'
npm ci --ignore-scripts

printf '\n[3/4] Checking pinned TypeScript and running tests\n'
typescript_version="$(node node_modules/typescript/bin/tsc --version)"
[[ "$typescript_version" == "$REQUIRED_TYPESCRIPT_VERSION" ]] \
  || fail "Expected ${REQUIRED_TYPESCRIPT_VERSION}, got ${typescript_version}."
npm test

printf '\n[4/4] Running source-map smoke calibration\n'
npm run smoke

printf '\nSetup, tests, and smoke calibration completed successfully.\n'
