# Deploying Imladris on Web

## 1. Compact Single-Container (Docker / Podman)

Build and run the entire stack (Web UI, API/Collab WebSocket, SQLite, and Python/SQL/Pandoc runner) in a single non-root container (`uid=10001`, port `8080`):

```bash
# Podman (rootless)
podman build -t imladris-on-web:latest -f Containerfile .
podman run -d --name imladris -p 8080:8080 -v imladris-data:/data imladris-on-web:latest

# Or with Compose (Docker or Podman)
docker compose -f compose.compact.yaml up -d --build
podman compose -f compose.compact.yaml up -d --build
```

## 2. Compact Kubernetes / k3s

Apply the single-file manifest (`Namespace`, `ConfigMap`, `PVC`, `Deployment`, `Service`):

```bash
kubectl apply -f deploy/k8s/compact.yaml
# or on k3s:
k3s kubectl apply -f deploy/k8s/compact.yaml
kubectl -n imladris port-forward svc/imladris 8080:80
```

## 3. Multi-Container & HA Kubernetes

For separate `web`, `api`, and `runner` containers or PostgreSQL HA:

```bash
kubectl apply -k deploy/k8s/
# or full Compose stack:
docker compose up -d
```
