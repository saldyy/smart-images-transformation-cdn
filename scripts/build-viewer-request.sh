#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LAMBDA_DIR="$ROOT_DIR/lambdas/viewer-request"
DIST_DIR="$ROOT_DIR/dist"
ZIP_PATH="$DIST_DIR/viewer-request.zip"

node "$ROOT_DIR/scripts/sync-shared.mjs"

mkdir -p "$DIST_DIR"
rm -f "$ZIP_PATH"

# No node_modules: this function has zero runtime dependencies and must stay
# well under Lambda@Edge's 1MB / no-layers limit.
(cd "$LAMBDA_DIR/src" && zip -r -X "$ZIP_PATH" . -x '*.test.mjs')

echo "built $ZIP_PATH"
