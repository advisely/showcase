#!/usr/bin/env bash
# The release gate: every check that applies to this project. A missing tool is a failure, never a skip.
# Independent checks run side by side; the browser tests wait for the build.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
names=()
pids=()
failed=0

start() {
  local name=$1
  shift
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "MISSING TOOL: $1" >"$logs/$name"
    false &
  else
    "$@" >"$logs/$name" 2>&1 &
  fi
  names+=("$name")
  pids+=("$!")
}

finish() {
  local i
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then
      echo "PASS  ${names[$i]}"
    else
      failed=1
      echo "FAIL  ${names[$i]}"
      tail -n 60 "$logs/${names[$i]}" | sed 's/^/      /'
    fi
  done
  names=()
  pids=()
}

start lint npx --no-install eslint . --max-warnings 0
start dead-code npx --no-install knip
start unit npx --no-install vitest run
start build npx --no-install vite build
start secrets gitleaks git --no-banner --redact .
start dependencies trivy fs --quiet --scanners vuln --include-dev-deps --severity HIGH,CRITICAL --exit-code 1 package-lock.json
start shell shellcheck scripts/gate.sh
finish

if [ "$failed" -eq 0 ]; then
  start browser npx --no-install playwright test
  finish
else
  echo "NOT RUN  browser (fix the failures above first)"
fi

exit "$failed"
