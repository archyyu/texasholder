# GitHub Actions Deployment to k3s

The workflow in [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)
builds the backend and the Angular frontend into Docker images, pushes them to
GitHub Container Registry (GHCR), and rolls them out to a k3s cluster using the
manifests in [`k8s/`](../k8s).

## Pipeline Overview

```
push to master (or manual "Run workflow")
  └─ build-and-push job
       ├─ backend  → Dockerfile (repo root, multi-stage Maven build)
       │            → ghcr.io/archyyu/texasholder-backend:{latest,sha}
       └─ frontend → angular-client/Dockerfile (Node build → nginx)
                    → ghcr.io/archyyu/texasholder-frontend:{latest,sha}
  └─ deploy job (needs build-and-push)
       ├─ installs kubectl, writes secrets.KUBECONFIG to ~/.kube/config
       ├─ kubectl apply: namespace → mysql (pvc/configmap/deployment) → wait ready
       │                 → backend-configmap → backend → frontend
       ├─ kubectl set image ...:{github.sha}  (pins this run's exact build)
       └─ kubectl rollout status backend + frontend
```

## One-Time Setup

### 1. Add the `KUBECONFIG` secret

On the k3s node, get the cluster admin kubeconfig:

```bash
sudo cat /etc/rancher/k3s/k3s.yaml
```

Replace `127.0.0.1` in the `server:` URL with the node's reachable IP/DNS name,
then add the whole file content as a repository secret:

**GitHub → repo → Settings → Secrets and variables → Actions → New repository secret**

| Name | Value |
|---|---|
| `KUBECONFIG` | Contents of the k3s kubeconfig (with reachable server URL) |

The kubeconfig user must have permission to apply deployments/services in the
`texasholder` namespace (the k3s admin config works).

### 2. (Recommended) Set the `API_BASE_URL` variable

The Angular client bakes the backend URL into its bundle at **image build time**.
Set it to the backend's NodePort address so browsers can reach the API:

**Settings → Variables → Actions → New repository variable**

| Name | Example value |
|---|---|
| `API_BASE_URL` | `http://192.168.1.100:30081` (your k3s node IP + backend NodePort) |

If unset, the workflow falls back to `http://localhost:30081`.

### 3. GHCR package visibility

The repository is public, so packages published by the workflow are public and
the cluster can pull them without credentials. If you make the repo (or the
packages) private later, create a pull secret on the cluster and reference it
with `imagePullSecrets` in the deployments:

```bash
kubectl create secret docker-registry ghcr-pull -n texasholder \
  --docker-server=ghcr.io \
  --docker-username=<your-github-username> \
  --docker-password=<PAT-with-read:packages>
```

## Running a Deployment

- **Automatic**: every push to `master` triggers the workflow.
- **Manual**: GitHub → Actions → "Build and Deploy to k3s" → Run workflow.

After a successful run:

| Service | Address |
|---|---|
| Frontend (Angular) | `http://<k3s-node-ip>:30082` |
| Backend API | `http://<k3s-node-ip>:30081` |
| Backend health | `http://<k3s-node-ip>:30081/actuator/health` |

## Useful Operations

```bash
# Watch the rollout
kubectl get pods -n texasholder -w

# Logs
kubectl logs -l app=backend -n texasholder --tail=100
kubectl logs -l app=frontend -n texasholder --tail=100

# Roll back to the previous build (replace <sha> with an earlier commit SHA)
kubectl set image deployment/backend backend=ghcr.io/archyyu/texasholder-backend:<sha> -n texasholder
kubectl set image deployment/frontend frontend=ghcr.io/archyyu/texasholder-frontend:<sha> -n texasholder

# Redeploy manually from your workstation (images are pulled from GHCR)
./k8s/apply.sh
```

## Notes & Limits

- **Tests are skipped** in the image build (`mvn package -DskipTests`). Add a
  separate CI job running `mvn test` if you want tests to gate deployments —
  note some existing tests (Karate) expect a running application.
- The MySQL root password and JWT secret are currently hardcoded in the k8s
  manifests / `application.yml`. Move them to Kubernetes Secrets before
  exposing the cluster publicly.
- The deploy job uses the k3s admin kubeconfig; for stricter security, create a
  dedicated ServiceAccount + Role limited to the `texasholder` namespace and use
  its token instead.
- Optional: wrap the `deploy` job in a GitHub **Environment** (e.g.
  `production`) with required reviewers to gate production rollouts.
