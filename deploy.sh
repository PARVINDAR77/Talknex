#!/usr/bin/env bash
# ==============================================================================
# TALKNEX PRODUCTION DOCKER DEPLOYMENT (VPS + HOST NGINX)
# ==============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/home/ubuntu/talknex}"
DOMAIN="${DOMAIN:-talknex.emperorsmartsolutions.com}"

echo ">>> [1/5] Updating repository..."
cd "$APP_DIR"
git config --global --add safe.directory "$APP_DIR" >/dev/null 2>&1 || true
git fetch origin main
git reset --hard origin/main

echo ">>> [2/5] Building Docker Images Sequentially..."
docker compose build api
docker compose build web
docker compose build voice-engine

echo ">>> [3/5] Starting Core Services..."
docker compose up -d postgres redis livekit livekit-sip voice-engine api web

echo ">>> [4/5] Applying Prisma Migrations..."
docker compose exec -T api npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma

echo ">>> [5/5] Reloading Host Nginx..."
if [ -f "/etc/nginx/sites-available/$DOMAIN" ]; then
  ln -sf "/etc/nginx/sites-available/$DOMAIN" "/etc/nginx/sites-enabled/$DOMAIN"
fi
nginx -t && systemctl reload nginx

echo "=================================================="
echo " TalkNex is LIVE on https://$DOMAIN"
echo "=================================================="
docker compose ps
