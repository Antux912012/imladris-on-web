# Deploying Imladris on Web

## 1. Compact Single-Container (Docker & Podman)

> **Security Note:** The compact all-in-one image runs Nginx, Node API, and the Python/SQL/Pandoc runner in one container (`uid=10001`). It is ideal for **single-user or trusted lab workstations**. For **multi-tenant / untrusted classroom or public deployments**, use Section 2 or Section 3 so the runner cannot access `JWT_SECRET` or the database.

```bash
# Podman (rootless)
podman build -t imladris-on-web:latest -f Containerfile .
podman run -d --name imladris \
  -p 8080:8080 \
  -e CORS_ORIGINS=http://localhost:8080 \
  -v imladris-data:/data \
  imladris-on-web:latest

# Or with Compose (Docker or Podman)
docker compose -f compose.compact.yaml up -d --build
podman compose -f compose.compact.yaml up -d --build
```

## 2. Multi-Container Stack (Docker Compose & Podman Compose)

The separated topology isolates `imladris-db` and `imladris-runner` (with `cap_drop: [ALL]`, `no-new-privileges`, `pids_limit: 256`, and `internal: true` networking) from the public edge.

```bash
export JWT_SECRET="$(openssl rand -hex 32)"
export SIGNATURE_HMAC_SECRET="$(openssl rand -hex 32)"
export RUNNER_SHARED_SECRET="$(openssl rand -hex 24)"
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
export PUBLIC_URL="https://imladris.example.org"
export CORS_ORIGINS="https://imladris.example.org"

# Docker Compose
docker compose -f docker-compose.yml up -d --build

# Podman Compose (rootless)
podman compose -f podman-compose.yml up -d --build
```

## 3. Kubernetes (`k8s` / `k3s`) Deployment

### A. Quick Compact Cluster (`k3s` / Single-Node)

```bash
kubectl apply -f deploy/k8s/compact.yaml
# or on k3s:
k3s kubectl apply -f deploy/k8s/compact.yaml

kubectl -n imladris rollout status deployment/imladris
kubectl -n imladris port-forward svc/imladris 8080:80
```

### B. Production Multi-Container & HA Kubernetes (`kustomize`)

1. **Create the namespace and secrets first** (never commit real secrets to Git):
   > Note: `deploy/k8s/deployment.yaml` injects `imladris-secrets` into `api`, while `runner` receives **only** `RUNNER_SHARED_SECRET` via `secretKeyRef` so untrusted user code cannot read `JWT_SECRET`.

   ```bash
   kubectl apply -f deploy/k8s/namespace.yaml

   kubectl -n imladris create secret generic imladris-secrets \
     --from-literal=JWT_SECRET="$(openssl rand -hex 32)" \
     --from-literal=SIGNATURE_HMAC_SECRET="$(openssl rand -hex 32)" \
     --from-literal=RUNNER_SHARED_SECRET="$(openssl rand -hex 24)" \
     --from-literal=ADMIN_PASSWORD="$(openssl rand -base64 18)" \
     --dry-run=client -o yaml | kubectl apply -f -
   ```

2. **Configure `PUBLIC_URL`, `CORS_ORIGINS`, and `TRUST_PROXY`** in your ConfigMap / Kustomize overlay (`PUBLIC_URL=https://imladris.example.org`, `CORS_ORIGINS=https://imladris.example.org`, `TRUST_PROXY=1`).

3. **Apply the manifests**:

   ```bash
   kubectl apply -k deploy/k8s/
   kubectl -n imladris rollout status deployment/imladris-studio
   kubectl -n imladris get pods,svc,pvc
   ```

4. **Expose via HTTPS Ingress (example)**:

   ```yaml
   apiVersion: networking.k8s.io/v1
   kind: Ingress
   metadata:
     name: imladris-ingress
     namespace: imladris
     annotations:
       nginx.ingress.kubernetes.io/proxy-body-size: "50m"
       nginx.ingress.kubernetes.io/proxy-read-timeout: "120"
   spec:
     tls:
       - hosts:
           - imladris.example.org
         secretName: imladris-tls
     rules:
       - host: imladris.example.org
         http:
           paths:
             - path: /
               pathType: Prefix
               backend:
                 service:
                   name: imladris-web
                   port:
                     number: 80
   ```

5. **Verify health & logs**:

   ```bash
   kubectl -n imladris logs deployment/imladris-studio -c api --tail=50
   kubectl -n imladris logs deployment/imladris-studio -c runner --tail=50
   ```
