#!/bin/sh
# Mac: double-click this file in the Finder. It does the same as start-server.sh.
exec sh "$(dirname "$0")/start-server.sh" "$@"
