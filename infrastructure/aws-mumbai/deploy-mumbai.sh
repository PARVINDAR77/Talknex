#!/usr/bin/env bash
# TalkNex AWS Mumbai (ap-south-1) — Zero-Downtime Production Deployment Script
set -euo pipefail

AWS_REGION="${AWS_REGION:-ap-south-1}"
ECS_CLUSTER="${ECS_CLUSTER:-talknex-mumbai-prod}"
ECR_REGISTRY="${ECR_REGISTRY:?ECR_REGISTRY must be set (e.g. <account>.dkr.ecr.ap-south-1.amazonaws.com)}"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD)}"
SECRETS_MANAGER_ARN="${SECRETS_MANAGER_ARN:?SECRETS_MANAGER_ARN must be set}"
ECS_TASK_EXECUTION_ROLE_ARN="${ECS_TASK_EXECUTION_ROLE_ARN:?ECS_TASK_EXECUTION_ROLE_ARN must be set}"
ECS_TASK_ROLE_ARN="${ECS_TASK_ROLE_ARN:?ECS_TASK_ROLE_ARN must be set}"
CORS_ORIGIN="${CORS_ORIGIN:-https://talknex.com}"
LIVEKIT_URL="${LIVEKIT_URL:?LIVEKIT_URL must be set}"
LIVEKIT_PUBLIC_URL="${LIVEKIT_PUBLIC_URL:?LIVEKIT_PUBLIC_URL must be set}"
INTERNAL_API_URL="${INTERNAL_API_URL:-http://api.talknex.internal:4000}"
VOICE_ENGINE_URL="${VOICE_ENGINE_URL:-http://voice-engine.talknex.internal:8081}"
NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://talknex.com}"
AWS_S3_RECORDINGS_BUCKET="${AWS_S3_RECORDINGS_BUCKET:-talknex-recordings-ap-south-1}"
API_HEALTH_URL="${API_HEALTH_URL:-https://talknex.com/api/v1/health/ready}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
RENDER_DIR="$(mktemp -d)"
trap 'rm -rf "${RENDER_DIR}"' EXIT

echo "[1/7] Running pre-deploy validation (build, compose config, tests)..."
cd "${REPO_ROOT}"
docker compose config >/dev/null
npm run build
npm --workspace=@talknex/api run test

echo "[2/7] Capturing pre-deploy RDS snapshot & enforcing S3 Opus Glacier lifecycle..."
"${SCRIPT_DIR}/backup-and-rollback.sh" snapshot "${IMAGE_TAG}"
"${SCRIPT_DIR}/backup-and-rollback.sh" apply-s3-lifecycle

echo "[3/7] Authenticating to ECR (${AWS_REGION}) & pushing pinned images (${IMAGE_TAG})..."
aws ecr get-login-password --region "${AWS_REGION}" | docker login --username AWS --password-stdin "${ECR_REGISTRY}"

docker build -f infrastructure/docker/Dockerfile.api -t "${ECR_REGISTRY}/talknex-api:${IMAGE_TAG}" .
docker build -f infrastructure/docker/Dockerfile.web -t "${ECR_REGISTRY}/talknex-web:${IMAGE_TAG}" .
docker build -f infrastructure/docker/Dockerfile.voice-engine -t "${ECR_REGISTRY}/talknex-voice-engine:${IMAGE_TAG}" .

docker push "${ECR_REGISTRY}/talknex-api:${IMAGE_TAG}"
docker push "${ECR_REGISTRY}/talknex-web:${IMAGE_TAG}"
docker push "${ECR_REGISTRY}/talknex-voice-engine:${IMAGE_TAG}"

echo "[4/7] Recording previous ECS task definition revisions for instant rollback..."
PREV_API_TASK="$(aws ecs describe-services --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --services talknex-api --query 'services[0].taskDefinition' --output text)"
PREV_WEB_TASK="$(aws ecs describe-services --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --services talknex-web --query 'services[0].taskDefinition' --output text)"
PREV_VE_TASK="$(aws ecs describe-services --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --services talknex-voice-engine --query 'services[0].taskDefinition' --output text)"
echo "Rollback refs -> api=${PREV_API_TASK} web=${PREV_WEB_TASK} voice-engine=${PREV_VE_TASK}"

render_task_def() {
  local src="$1"
  local dst="$2"
  export ECR_REGISTRY IMAGE_TAG SECRETS_MANAGER_ARN ECS_TASK_EXECUTION_ROLE_ARN ECS_TASK_ROLE_ARN
  export CORS_ORIGIN LIVEKIT_URL LIVEKIT_PUBLIC_URL INTERNAL_API_URL VOICE_ENGINE_URL
  export NEXT_PUBLIC_SITE_URL AWS_S3_RECORDINGS_BUCKET
  envsubst < "${src}" > "${dst}"
}

echo "[5/8] Registering ECS task definitions..."
render_task_def "${SCRIPT_DIR}/ecs-task-api.json" "${RENDER_DIR}/api.json"
render_task_def "${SCRIPT_DIR}/ecs-task-web.json" "${RENDER_DIR}/web.json"
render_task_def "${SCRIPT_DIR}/ecs-task-voice-engine.json" "${RENDER_DIR}/voice-engine.json"

NEW_API_TASK="$(aws ecs register-task-definition --region "${AWS_REGION}" --cli-input-json "file://${RENDER_DIR}/api.json" --query 'taskDefinition.taskDefinitionArn' --output text)"
NEW_WEB_TASK="$(aws ecs register-task-definition --region "${AWS_REGION}" --cli-input-json "file://${RENDER_DIR}/web.json" --query 'taskDefinition.taskDefinitionArn' --output text)"
NEW_VE_TASK="$(aws ecs register-task-definition --region "${AWS_REGION}" --cli-input-json "file://${RENDER_DIR}/voice-engine.json" --query 'taskDefinition.taskDefinitionArn' --output text)"

if [[ -n "${ECS_SUBNETS:-}" && -n "${ECS_SECURITY_GROUPS:-}" ]]; then
  echo "[6/8] Running Prisma database migrations via one-off ECS Fargate task..."
  MIGRATE_TASK_ARN="$(aws ecs run-task \
    --region "${AWS_REGION}" \
    --cluster "${ECS_CLUSTER}" \
    --launch-type FARGATE \
    --task-definition "${NEW_API_TASK}" \
    --network-configuration "awsvpcConfiguration={subnets=[${ECS_SUBNETS}],securityGroups=[${ECS_SECURITY_GROUPS}],assignPublicIp=DISABLED}" \
    --overrides '{"containerOverrides":[{"name":"talknex-api","command":["npx","prisma","migrate","deploy","--schema=apps/api/prisma/schema.prisma"]}]}' \
    --query 'tasks[0].taskArn' \
    --output text)"
  aws ecs wait tasks-stopped --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --tasks "${MIGRATE_TASK_ARN}"
  MIGRATE_EXIT_CODE="$(aws ecs describe-tasks --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --tasks "${MIGRATE_TASK_ARN}" --query 'tasks[0].containers[0].exitCode' --output text)"
  if [[ "${MIGRATE_EXIT_CODE}" != "0" ]]; then
    echo "ERROR: Prisma migrate deploy exited with code ${MIGRATE_EXIT_CODE}. Aborting ECS rollout." >&2
    exit 1
  fi
else
  echo "[6/8] Skipping ECS one-off migration task (set ECS_SUBNETS and ECS_SECURITY_GROUPS to run automatically)."
fi

echo "[7/8] Rolling out ECS services (deployment circuit breaker enabled)..."
aws ecs update-service --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --service talknex-api --task-definition "${NEW_API_TASK}" --deployment-configuration "deploymentCircuitBreaker={enable=true,rollback=true},maximumPercent=200,minimumHealthyPercent=100"
aws ecs update-service --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --service talknex-web --task-definition "${NEW_WEB_TASK}" --deployment-configuration "deploymentCircuitBreaker={enable=true,rollback=true},maximumPercent=200,minimumHealthyPercent=100"
aws ecs update-service --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --service talknex-voice-engine --task-definition "${NEW_VE_TASK}" --deployment-configuration "deploymentCircuitBreaker={enable=true,rollback=true},maximumPercent=200,minimumHealthyPercent=100"

aws ecs wait services-stable --region "${AWS_REGION}" --cluster "${ECS_CLUSTER}" --services talknex-api talknex-web talknex-voice-engine

echo "[8/8] Verifying production readiness endpoint: ${API_HEALTH_URL}"
curl -fsS "${API_HEALTH_URL}" | grep -q '"status":"ready"'
echo "TalkNex deployment ${IMAGE_TAG} to AWS Mumbai (${AWS_REGION}) completed successfully."
