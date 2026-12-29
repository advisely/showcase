#!/usr/bin/env bash
# The release gate: every check that applies to this project, on committed code.
# A missing tool is a failure, never a skip. Independent checks run side by side; the browser tests wait for the build.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

if [ -n "$(git status --porcelain)" ]; then
  echo "FAIL  clean tree: commit or stash first, so that what passes is what ships"
  git status --short
  exit 1
fi

bin=node_modules/.bin
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
names=()
pids=()
failed=0

start() {
  local name=$1
  shift
  "$@" >"$logs/$name" 2>&1 &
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

start installed npm ls --all
start lint "$bin/eslint" . --max-warnings 0
start dead-code "$bin/knip"
start unit "$bin/vitest" run
start build "$bin/vite" build
start secrets gitleaks git --no-banner --redact .
start dependencies trivy fs --quiet --scanners vuln --include-dev-deps --severity MEDIUM,HIGH,CRITICAL --exit-code 1 package-lock.json
start code-scan semgrep scan --quiet --error --metrics=off --config p/javascript --config p/react src scripts
start shell shellcheck scripts/gate.sh
finish

if [ "$failed" -eq 0 ]; then
  start browser "$bin/playwright" test
  finish
else
  echo "NOT RUN  browser (fix the failures above first)"
fi

exit "$failed"
