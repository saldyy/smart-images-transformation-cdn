#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LAMBDA_DIR="$ROOT_DIR/lambdas/origin-failover"
DIST_DIR="$ROOT_DIR/dist"
ZIP_PATH="$DIST_DIR/origin-failover.zip"

node "$ROOT_DIR/scripts/sync-shared.mjs"

mkdir -p "$DIST_DIR"
rm -f "$ZIP_PATH"

# sharp ships platform/arch-specific native binaries. Installing on a
# non-matching host (e.g. macOS/arm64) pulls the wrong binary and crashes at
# runtime, so install inside a container matching Lambda's x86_64 execution
# environment whenever Docker is available.
if command -v docker >/dev/null 2>&1; then
  # The container runs as root by default; chown node_modules back to the
  # host user afterwards so a plain `rm -rf` from the host can clean it up
  # next time (root-owned files from a prior run would otherwise block it).
  docker run --rm --platform linux/amd64 \
    --entrypoint /bin/bash \
    -v "$LAMBDA_DIR":/var/task \
    -w /var/task \
    public.ecr.aws/lambda/nodejs:22 \
    -c "rm -rf node_modules && npm install --omit=dev --no-audit --no-fund && chown -R $(id -u):$(id -g) node_modules package-lock.json"
else
  echo "warning: docker not found, falling back to npm --os/--cpu flags (npm >= 10 required)" >&2
  rm -rf "$LAMBDA_DIR/node_modules"
  (cd "$LAMBDA_DIR" && npm install --omit=dev --os=linux --cpu=x64 --libc=glibc)
fi

(cd "$LAMBDA_DIR" && zip -r -X "$ZIP_PATH" src node_modules package.json -x '*.test.mjs')

echo "built $ZIP_PATH"
