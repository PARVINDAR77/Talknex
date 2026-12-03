#!/usr/bin/env bash
# TalkNex AWS Mumbai (ap-south-1) — Static Elastic IP EC2 User Data
# Provisions LiveKit Server v1.13.11 + LiveKit SIP v1.25 in host networking mode
# for Tata Tele IP-whitelisted SIP peering & Meta WhatsApp Business Calling.
set -euo pipefail

AWS_REGION="${AWS_REGION:-ap-south-1}"
SECRETS_MANAGER_ID="${SECRETS_MANAGER_ID:-talknex/prod/livekit}"
ELASTIC_IP_ALLOCATION_ID="${ELASTIC_IP_ALLOCATION_ID:-}"

# 1. OS packages & Docker installation (Ubuntu 24.04 / Debian)
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends ca-certificates curl jq unzip awscli

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable docker
  systemctl start docker
fi

# 2. Tune Linux UDP buffers for high-concurrency RTP media (10,000-20,000 & 50,000-60,000)
cat <<'EOF' >/etc/sysctl.d/99-talknex-rtp.conf
net.core.rmem_max=26214400
net.core.wmem_max=26214400
net.core.rmem_default=4194304
net.core.wmem_default=4194304
net.ipv4.udp_mem=65536 131072 262144
EOF
sysctl --system

# 3. Associate Static Elastic IP (for Tata Tele SIP IP whitelisting) if provided
IMDS_TOKEN="$(curl -sX PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")"
INSTANCE_ID="$(curl -sH "X-aws-ec2-metadata-token: ${IMDS_TOKEN}" http://169.254.169.254/latest/meta-data/instance-id)"

if [[ -n "${ELASTIC_IP_ALLOCATION_ID}" ]]; then
  aws ec2 associate-address \
    --region "${AWS_REGION}" \
    --instance-id "${INSTANCE_ID}" \
    --allocation-id "${ELASTIC_IP_ALLOCATION_ID}" \
    --allow-reassociation
fi

PUBLIC_EIP="$(curl -sH "X-aws-ec2-metadata-token: ${IMDS_TOKEN}" http://169.254.169.254/latest/meta-data/public-ipv4)"
echo "LiveKit SIP Node Static EIP: ${PUBLIC_EIP}"

# 4. Fetch secrets at boot from AWS Secrets Manager (zero plaintext secrets on disk in Git)
SECRET_JSON="$(aws secretsmanager get-secret-value \
  --region "${AWS_REGION}" \
  --secret-id "${SECRETS_MANAGER_ID}" \
  --query SecretString \
  --output text)"

LIVEKIT_API_KEY="$(echo "${SECRET_JSON}" | jq -r '.LIVEKIT_API_KEY')"
LIVEKIT_API_SECRET="$(echo "${SECRET_JSON}" | jq -r '.LIVEKIT_API_SECRET')"
REDIS_ADDR="$(echo "${SECRET_JSON}" | jq -r '.REDIS_ADDR')"
REDIS_PASSWORD="$(echo "${SECRET_JSON}" | jq -r '.REDIS_PASSWORD // empty')"

mkdir -p /opt/talknex-livekit
chmod 700 /opt/talknex-livekit

cat <<EOF >/opt/talknex-livekit/livekit.yaml
port: 7880
prometheus_port: 6789
rtc:
  tcp_port: 7881
  port_range_start: 50000
  port_range_end: 60000
  use_external_ip: true
  node_ip: ${PUBLIC_EIP}
redis:
  address: ${REDIS_ADDR}
  password: "${REDIS_PASSWORD}"
keys:
  ${LIVEKIT_API_KEY}: ${LIVEKIT_API_SECRET}
EOF
chmod 600 /opt/talknex-livekit/livekit.yaml

cat <<EOF >/opt/talknex-livekit/sip.yaml
api_key: ${LIVEKIT_API_KEY}
api_secret: ${LIVEKIT_API_SECRET}
ws_url: ws://127.0.0.1:7880
redis:
  address: ${REDIS_ADDR}
  password: "${REDIS_PASSWORD}"
sip_port: 5060
tls:
  port: 5061
rtp_port: 10000-20000
use_external_ip: true
nat_1_to_1_ip: ${PUBLIC_EIP}
prometheus_port: 6790
logging:
  level: info
EOF
chmod 600 /opt/talknex-livekit/sip.yaml

cat <<'EOF' >/opt/talknex-livekit/docker-compose.yml
services:
  livekit:
    image: livekit/livekit-server:v1.13.11
    container_name: talknex-livekit
    restart: unless-stopped
    network_mode: host
    command: ["--config", "/etc/livekit.yaml"]
    volumes:
      - /opt/talknex-livekit/livekit.yaml:/etc/livekit.yaml:ro

  livekit-sip:
    image: livekit/sip:v1.25
    container_name: talknex-livekit-sip
    restart: unless-stopped
    network_mode: host
    depends_on:
      - livekit
    environment:
      SIP_CONFIG_FILE: /etc/sip.yaml
    volumes:
      - /opt/talknex-livekit/sip.yaml:/etc/sip.yaml:ro
EOF

docker compose -f /opt/talknex-livekit/docker-compose.yml pull
docker compose -f /opt/talknex-livekit/docker-compose.yml up -d
