#!/usr/bin/env bash
set -euo pipefail

# Kali3977 Dedicated Isolated Kali Linux Runner — Cloud Run Deployment Script
# Deploys the standalone runner in ./runner as a SEPARATE isolated Cloud Run service.
# NEVER run untrusted player commands inside the main Kali3977 application server.
#
# Usage:
#   PROJECT_ID="your-gcp-project" REGION="asia-east1" ./runner/deploy-cloudrun.sh

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${REGION:-asia-east1}"
SERVICE_NAME="${SERVICE_NAME:-kali3977-runner}"
SECRET_NAME="${SECRET_NAME:-TERMINAL_RUNNER_AUTH_TOKEN}"
IMAGE_URI="gcr.io/${PROJECT_ID}/${SERVICE_NAME}:latest"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "Error: Set PROJECT_ID=<your-gcp-project-id> or run 'gcloud config set project <PROJECT_ID>' first." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "==> Target GCP Project: ${PROJECT_ID}"
echo "==> Target Region:      ${REGION}"
echo "==> Runner Service:     ${SERVICE_NAME}"

# 1. Ensure Secret Manager secret exists (creates a 32-byte random hex token if absent)
if ! gcloud secrets describe "${SECRET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  echo "==> Creating Secret Manager secret '${SECRET_NAME}' with a strong random 64-hex token..."
  GENERATED_TOKEN="$(openssl rand -hex 32)"
  printf '%s' "${GENERATED_TOKEN}" | gcloud secrets create "${SECRET_NAME}" \
    --project="${PROJECT_ID}" \
    --replication-policy="automatic" \
    --data-file=-
  echo "    Secret '${SECRET_NAME}' created in Google Cloud Secret Manager."
  echo "    Retrieve it securely when configuring your Kali3977 backend secret:"
  echo "      gcloud secrets versions access latest --secret=${SECRET_NAME} --project=${PROJECT_ID}"
else
  echo "==> Reusing existing Secret Manager secret '${SECRET_NAME}'."
fi

# 2. Build the Kali Linux isolated runner container image from ./runner
echo "==> Building Kali Linux runner container image (${IMAGE_URI})..."
gcloud builds submit "${SCRIPT_DIR}" \
  --project="${PROJECT_ID}" \
  --tag "${IMAGE_URI}"

# 3. Deploy as a SEPARATE isolated Cloud Run service
echo "==> Deploying isolated Cloud Run service '${SERVICE_NAME}'..."
gcloud run deploy "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --image "${IMAGE_URI}" \
  --region "${REGION}" \
  --port 8081 \
  --cpu 1 \
  --memory 1Gi \
  --concurrency 20 \
  --min-instances 0 \
  --max-instances 1 \
  --timeout 3600 \
  --session-affinity \
  --allow-unauthenticated \
  --set-secrets="TERMINAL_RUNNER_AUTH_TOKEN=${SECRET_NAME}:latest"

RUNNER_URL="$(gcloud run services describe "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --region "${REGION}" \
  --format='value(status.url)')"

echo ""
echo "==> Isolated Kali Linux runner deployed successfully!"
echo "    TERMINAL_RUNNER_URL=${RUNNER_URL}"
echo ""
echo "Next steps:"
echo "  1. Configure these backend-only secrets on the main Kali3977 app (Settings -> Secrets or Cloud Run env/secrets):"
echo "       TERMINAL_RUNNER_URL=${RUNNER_URL}"
echo "       TERMINAL_RUNNER_AUTH_TOKEN=<value from Secret Manager '${SECRET_NAME}'>"
echo "  2. Verify live end-to-end execution before opening the app:"
echo "       TERMINAL_RUNNER_URL=${RUNNER_URL} \\"
echo "       TERMINAL_RUNNER_AUTH_TOKEN=\"\$(gcloud secrets versions access latest --secret=${SECRET_NAME} --project=${PROJECT_ID})\" \\"
echo "       node runner/verify-runner.mjs"
