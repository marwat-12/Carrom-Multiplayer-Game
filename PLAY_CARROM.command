#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  open "./offline/PLAY_OFFLINE_INSTANT.html" 2>/dev/null || xdg-open "./offline/PLAY_OFFLINE_INSTANT.html" 2>/dev/null
  exit 0
fi
if [ ! -d "node_modules" ]; then
  npm install
fi
(sleep 2 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null)) &
node server/index.js
