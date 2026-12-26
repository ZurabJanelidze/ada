#!/bin/bash
# Only the loopback interface and the local preview database are used.
set -euo pipefail
cd "$(dirname "$0")"
export WRANGLER_SEND_METRICS=false
wrangler=(npx --yes wrangler@4.92.0)
if [ -n "${ADA_WRANGLER-}" ]; then wrangler=("$ADA_WRANGLER"); fi
state="$PWD/.wrangler/preview"
CI=true "${wrangler[@]}" d1 migrations apply DB --local --persist-to "$state"
echo "Open http://localhost:8787/"
exec "${wrangler[@]}" dev --local --ip 127.0.0.1 --port 8787 --persist-to "$state"
