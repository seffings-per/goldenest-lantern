#!/usr/bin/env bash
# Usage: check-live.sh URL FILE — passes once the page at URL matches FILE.
# Each build's page names its own code files, so a match means it's that build.
for attempt in 1 2 3 4 5 6; do
  if curl -fsS -m 20 "$1/?check=$RANDOM$attempt" | cmp -s - "$2"; then
    echo "The live app is this version."
    exit 0
  fi
  [ "$attempt" = 6 ] || sleep "${WAIT:-10}"
done
echo "::error::Published, but the live app doesn't match this version."
exit 1
