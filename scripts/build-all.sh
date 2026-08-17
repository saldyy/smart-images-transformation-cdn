#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

bash "$ROOT_DIR/scripts/build-viewer-request.sh"
bash "$ROOT_DIR/scripts/build-origin-failover.sh"

echo "both lambdas built in $ROOT_DIR/dist"
