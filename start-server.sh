#!/bin/sh
# Starts the High Noon server on Linux and Mac: ./start-server.sh  (or ./start-server.sh stop)
cd "$(dirname "$0")" || exit 1

# Keeps a window open long enough to read what went wrong.
wait_for_enter() {
  if [ -t 0 ]; then printf 'Press Enter to close. '; read -r _; fi
}

if ! command -v node >/dev/null 2>&1; then
  echo 'Node.js is not installed. Get version 20 or newer from https://nodejs.org and start this again.'
  wait_for_enter
  exit 1
fi

node tools/stop-old-server.js "$@"
if [ $? -eq 3 ]; then
  wait_for_enter
  exit 0
fi

# Install on the first start, and again after an update changed the list of libraries.
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then npm install || exit 1; fi
npm start
status=$?
wait_for_enter
exit $status
