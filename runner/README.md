# Kali3977 Isolated Kali Linux Execution Runner

This directory contains the **dedicated external execution runner** required to power real Kali Linux shell sessions in the Kali3977 Integrated Terminal.

For security, player shell commands are **never** executed inside the main Kali3977 Cloud Run application server or production database server. Instead, the backend authenticates to this isolated runner over HTTPS/WSS using a secret Bearer token (`TERMINAL_RUNNER_AUTH_TOKEN`).

## Quick Deployment (Recommended)

Run the included script from a machine with `gcloud` authenticated to your Google Cloud project:

```bash
chmod +x runner/deploy-cloudrun.sh
PROJECT_ID=<YOUR_GCP_PROJECT_ID> REGION=asia-east1 ./runner/deploy-cloudrun.sh
```

The script automatically:
1. Generates and stores a strong 64-character hex secret in Google Cloud Secret Manager (`TERMINAL_RUNNER_AUTH_TOKEN`).
2. Builds `runner/Dockerfile` (`kalilinux/kali-rolling`, non-root `kaliuser` UID 10001, read-only `/opt/kali3977-runner`, dedicated `0700` workspace directory).
3. Deploys a **separate** isolated Cloud Run service (`kali3977-runner`) with `--port 8081`, `--max-instances 1`, `--session-affinity`, and `--timeout 3600`.
4. Outputs the deployed `TERMINAL_RUNNER_URL`.

## Manual Deployment Steps

### 1. Generate and Store a Strong Runner Auth Token

```bash
openssl rand -hex 32 | gcloud secrets create TERMINAL_RUNNER_AUTH_TOKEN \
  --project=<PROJECT_ID> \
  --replication-policy=automatic \
  --data-file=-
```

### 2. Build and Deploy the Separate Isolated Runner Service

```bash
gcloud builds submit ./runner \
  --project=<PROJECT_ID> \
  --tag gcr.io/<PROJECT_ID>/kali3977-runner:latest

gcloud run deploy kali3977-runner \
  --project=<PROJECT_ID> \
  --image gcr.io/<PROJECT_ID>/kali3977-runner:latest \
  --region asia-east1 \
  --port 8081 \
  --cpu 1 \
  --memory 1Gi \
  --concurrency 20 \
  --min-instances 0 \
  --max-instances 1 \
  --timeout 3600 \
  --session-affinity \
  --allow-unauthenticated \
  --set-secrets="TERMINAL_RUNNER_AUTH_TOKEN=TERMINAL_RUNNER_AUTH_TOKEN:latest"
```

> **Why `--allow-unauthenticated` and `--max-instances 1` on Cloud Run:**
> - `runner/server.mjs` enforces constant-time secret token authentication (`Authorization: Bearer <TERMINAL_RUNNER_AUTH_TOKEN>` and `X-Terminal-Runner-Token`) on **every** HTTP and WebSocket route (including `/health`). Cloud Run's `--no-allow-unauthenticated` flag intercepts `Authorization: Bearer` for Google OIDC JWTs and would reject custom runner Bearer tokens with HTTP 401 before requests reach the runner.
> - Because `runner/server.mjs` tracks active isolated workspaces in process memory, `--max-instances 1` prevents split-brain routing between instances. For multi-node horizontal scaling, deploy behind a per-session orchestrator (GKE Sandbox / gVisor or Firecracker/Kata microVMs).
> - Setting `--min-instances 1` eliminates cold starts if you want instant first-click health checks.
>
> **Production Hardening Recommendations:**
> - Run the runner in a separate GCP project or VPC with egress firewall rules blocking access to your Cloud SQL instance, metadata server (`169.254.169.254`), and main backend internal services.
> - Restrict ingress using Cloud Armor or Direct VPC Egress so only the Kali3977 backend can reach the runner URL.
> - For multi-tenant production workloads, prefer GKE Sandbox (`gVisor`) or Firecracker/Kata microVMs per player session with `--cap-drop=ALL`, `--security-opt=no-new-privileges`, read-only rootfs, and strict PID/CPU/RAM cgroup limits.

## 3. Configure Backend-Only Secrets on Kali3977

Set these **backend-only** secrets in AI Studio (**Settings -> Secrets**) or on the main Kali3977 Cloud Run service (NEVER expose them as `VITE_*` variables):

```bash
TERMINAL_RUNNER_URL=https://<your-deployed-kali3977-runner-url>
TERMINAL_RUNNER_AUTH_TOKEN=<same-secret-token-from-secret-manager>
```

## 4. Verify Live Connectivity & Real Kali Linux Execution

Run the verification script against your deployed runner:

```bash
TERMINAL_RUNNER_URL=https://<your-deployed-kali3977-runner-url> \
TERMINAL_RUNNER_AUTH_TOKEN="$(gcloud secrets versions access latest --secret=TERMINAL_RUNNER_AUTH_TOKEN --project=<PROJECT_ID>)" \
node runner/verify-runner.mjs
```

Then restart/redeploy the Kali3977 backend and open **Workspace Terminal** (`Ctrl + `` ` ``) to confirm:
- `Terminal Interface: Available`
- `Execution Runner: Connected (<latency>ms)`
- `Isolated Session: Inactive (0/2)` -> click **Start Isolated Session** -> `Active (1/2)` and run `pwd`, `ls`, `whoami`.
