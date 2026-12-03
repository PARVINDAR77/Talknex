#!/usr/bin/env bash
# TalkNex AWS Mumbai (ap-south-1) — Backup, Rollback & Cache Invalidation Script
set -euo pipefail

AWS_REGION="${AWS_REGION:-ap-south-1}"
RDS_INSTANCE_ID="${RDS_INSTANCE_ID:-talknex-prod-pg17}"
ECS_CLUSTER="${ECS_CLUSTER:-talknex-mumbai-prod}"
S3_RECORDINGS_BUCKET="${S3_RECORDINGS_BUCKET:-talknex-recordings-ap-south-1}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

usage() {
  cat <<'EOF'
Usage:
  ./backup-and-rollback.sh snapshot <release-tag>
  ./backup-and-rollback.sh apply-s3-lifecycle
  ./backup-and-rollback.sh rollback-ecs <service-name> <task-definition-arn-or-family-rev>
  ./backup-and-rollback.sh restore-rds <snapshot-id> <new-instance-id>
  ./backup-and-rollback.sh invalidate-redis-hotfacts <redis-host> [redis-port]
EOF
}

cmd_snapshot() {
  local tag="${1:?release-tag required}"
  local sanitized_tag
  sanitized_tag="$(echo "${tag}" | tr -cd 'a-zA-Z0-9-')"
  local snapshot_id="talknex-pre-${sanitized_tag}-$(date -u +%Y%m%d%H%M%S)"

  echo "[backup] Creating RDS PostgreSQL 17 snapshot: ${snapshot_id}"
  aws rds create-db-snapshot \
    --region "${AWS_REGION}" \
    --db-instance-identifier "${RDS_INSTANCE_ID}" \
    --db-snapshot-identifier "${snapshot_id}" \
    --tags Key=Project,Value=TalkNex Key=ReleaseTag,Value="${tag}"

  echo "[backup] Waiting for snapshot ${snapshot_id} to become available..."
  aws rds wait db-snapshot-available \
    --region "${AWS_REGION}" \
    --db-snapshot-identifier "${snapshot_id}"
  echo "[backup] Snapshot ready: ${snapshot_id}"
}

cmd_apply_s3_lifecycle() {
  echo "[s3] Applying 30-day Glacier lifecycle policy to s3://${S3_RECORDINGS_BUCKET}"
  aws s3api put-bucket-lifecycle-configuration \
    --region "${AWS_REGION}" \
    --bucket "${S3_RECORDINGS_BUCKET}" \
    --lifecycle-configuration "file://${SCRIPT_DIR}/s3-recordings-lifecycle.json"

  echo "[s3] Enforcing private PublicAccessBlock on s3://${S3_RECORDINGS_BUCKET}"
  aws s3api put-public-access-block \
    --region "${AWS_REGION}" \
    --bucket "${S3_RECORDINGS_BUCKET}" \
    --public-access-block-configuration \
      "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"
}

cmd_rollback_ecs() {
  local service_name="${1:?ecs service name required}"
  local task_def="${2:?previous task definition family:revision required}"

  echo "[rollback] Reverting ECS service ${service_name} on ${ECS_CLUSTER} -> ${task_def}"
  aws ecs update-service \
    --region "${AWS_REGION}" \
    --cluster "${ECS_CLUSTER}" \
    --service "${service_name}" \
    --task-definition "${task_def}" \
    --force-new-deployment

  echo "[rollback] Waiting for ECS services-stable..."
  aws ecs wait services-stable \
    --region "${AWS_REGION}" \
    --cluster "${ECS_CLUSTER}" \
    --services "${service_name}"
  echo "[rollback] ECS service ${service_name} stabilized on ${task_def}"
}

cmd_restore_rds() {
  local snapshot_id="${1:?snapshot-id required}"
  local target_instance="${2:?target restored instance id required}"

  echo "[restore] Restoring ${snapshot_id} into new RDS instance ${target_instance} (ap-south-1)"
  aws rds restore-db-instance-from-db-snapshot \
    --region "${AWS_REGION}" \
    --db-instance-identifier "${target_instance}" \
    --db-snapshot-identifier "${snapshot_id}" \
    --no-publicly-accessible

  aws rds wait db-instance-available \
    --region "${AWS_REGION}" \
    --db-instance-identifier "${target_instance}"
  echo "[restore] Restored RDS instance ${target_instance} is available. Verify and swap endpoint cleanly."
}

cmd_invalidate_redis_hotfacts() {
  local redis_host="${1:?redis-host required}"
  local redis_port="${2:-6379}"
  local cursor="0"
  local deleted=0

  echo "[redis] Scanning hotfacts:* keys safely via non-blocking SCAN..."
  while :; do
    readarray -t scan_out < <(redis-cli -h "${redis_host}" -p "${redis_port}" --raw SCAN "${cursor}" MATCH "hotfacts:*" COUNT 200)
    cursor="${scan_out[0]:-0}"
    if [[ "${#scan_out[@]}" -gt 1 ]]; then
      for key in "${scan_out[@]:1}"; do
        if [[ -n "${key}" ]]; then
          redis-cli -h "${redis_host}" -p "${redis_port}" DEL "${key}" >/dev/null
          deleted=$((deleted + 1))
        fi
      done
    fi
    if [[ "${cursor}" == "0" ]]; then
      break
    fi
  done
  echo "[redis] Invalidated ${deleted} hotfacts keys via SCAN."
}

ACTION="${1:-}"
shift || true

case "${ACTION}" in
  snapshot) cmd_snapshot "$@" ;;
  apply-s3-lifecycle) cmd_apply_s3_lifecycle ;;
  rollback-ecs) cmd_rollback_ecs "$@" ;;
  restore-rds) cmd_restore_rds "$@" ;;
  invalidate-redis-hotfacts) cmd_invalidate_redis_hotfacts "$@" ;;
  *) usage; exit 1 ;;
esac
