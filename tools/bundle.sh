#!/bin/sh
# Builds dist/worker.js: rules.js + index.js in one file, for pasting into the Cloudflare editor.
cd "$(dirname "$0")/.."
{ echo "// SafeGuard NG Worker (built $(date -u +%Y-%m-%dT%H:%MZ)). Edit worker/src/*.js, then run tools/bundle.sh."
  sed 's/^export const /const /' worker/src/rules.js
  grep -v '^import ' worker/src/index.js | sed 's/^export { .* };$//'
} > dist/worker.js
node --check dist/worker.js && echo "dist/worker.js: $(wc -l < dist/worker.js) lines"
