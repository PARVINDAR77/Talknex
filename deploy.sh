#!/usr/bin/env bash
set -euo pipefail

# Emperor Nexus / TalkNex — Fast VPS Deploy Script
# Usage:
#   ./deploy.sh          # git pull + auto-detect & rebuild only changed services (web / api / voice-engine)
#   ./deploy.sh web      # git pull + rebuild only web
#   ./deploy.sh api      # git pull + rebuild only api (+ Prisma migrate)
#   ./deploy.sh voice    # git pull + rebuild only voice-engine
#   ./deploy.sh all      # git pull + rebuild api, web, and voice-engine

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BRANCH="${DEPLOY_BRANCH:-main}"
TARGET="${1:-auto}"

cd "$REPO_DIR"

echo "==> [1/4] Fetching & pulling origin/${BRANCH}..."
OLD_HEAD="$(git rev-parse HEAD)"
git fetch origin "$BRANCH"
git pull --ff-only origin "$BRANCH"
NEW_HEAD="$(git rev-parse HEAD)"
echo "    Commit: ${OLD_HEAD:0:7} -> ${NEW_HEAD:0:7}"

SERVICES=()

case "$TARGET" in
  web)
    SERVICES=(web)
    ;;
  api)
    SERVICES=(api)
    ;;
  voice|voice-engine|voice-worker)
    SERVICES=(voice-engine voice-worker)
    ;;
  all)
    SERVICES=(api web voice-engine voice-worker)
    ;;
  auto)
    if [ "$OLD_HEAD" = "$NEW_HEAD" ]; then
      echo "==> Already up to date. Rebuilding web by default (pass 'all' to rebuild everything)."
      SERVICES=(web)
    else
      CHANGED="$(git diff --name-only "$OLD_HEAD" "$NEW_HEAD")"
      echo "$CHANGED" | grep -qE '^(apps/web/|packages/|package.*\.json|infrastructure/docker/Dockerfile\.web)' && SERVICES+=(web) || true
      echo "$CHANGED" | grep -qE '^(apps/api/|packages/|package.*\.json|infrastructure/docker/Dockerfile\.api)' && SERVICES+=(api) || true
      echo "$CHANGED" | grep -qE '^(services/voice-engine/|infrastructure/docker/Dockerfile\.voice-engine)' && SERVICES+=(voice-engine voice-worker) || true

      if [ ${#SERVICES[@]} -eq 0 ]; then
        echo "==> No app code changes detected; restarting web only."
        SERVICES=(web)
      fi
    fi
    ;;
  *)
    echo "Usage: $0 [auto|web|api|voice|all]"
    exit 1
    ;;
esac

echo "==> [2/4] Building & restarting service(s): ${SERVICES[*]}"
docker compose up -d --build --no-deps "${SERVICES[@]}"

if printf '%s\n' "${SERVICES[@]}" | grep -qx 'api'; then
  echo "==> [3/4] Applying Prisma migrations (if any)..."
  docker compose exec -T api npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma || true
else
  echo "==> [3/4] Skipping DB migrations (api not changed)."
fi

echo "==> [4/4] Reloading Nginx & checking container status..."
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet nginx; then
  systemctl reload nginx || true
fi

docker compose ps
echo "==> Deploy complete (${NEW_HEAD:0:7})!"
