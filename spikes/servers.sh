#!/bin/sh
# Serves the production build on :4173 (the closest local stand-in for Vercel static hosting). Idempotent.
cd "$(dirname "$0")/.."
if curl -s -o /dev/null -m 2 http://localhost:4173; then echo "preview already running"; exit 0; fi
setsid nohup npx vite preview --port 4173 --strictPort --bypass-lock >/tmp/p1.log 2>&1 &
sleep 4
