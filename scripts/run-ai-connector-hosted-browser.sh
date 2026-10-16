#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
proxy_ca_file="${NODE_EXTRA_CA_CERTS:-/usr/local/share/ca-certificates/environment-proxy-ca.crt}"
test -r "$proxy_ca_file"
export BUILDX_CONFIG="${BUILDX_CONFIG:-/workspace/.cache/arbor-buildx}"
docker_local() {
  env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY -u DOCKER_CERT_PATH \
    docker --host=unix:///var/run/docker.sock "$@"
}
docker_local info --format '{{.ServerVersion}}'
docker_local build --secret id=proxy_ca,src=/etc/ssl/certs/ca-certificates.crt \
  -t arbor-browser-validation:20261016 "$repo_root/scripts/ai-connector-browser"
docker_local run --rm --shm-size=512m \
  --mount "type=bind,src=$repo_root,dst=/workspace/arbor-vitae,readonly" \
  --mount "type=bind,src=$proxy_ca_file,dst=/run/environment-proxy-ca.crt,readonly" \
  --mount type=bind,src=/etc/ssl/certs/ca-certificates.crt,dst=/run/ca-bundle.pem,readonly \
  -e NODE_EXTRA_CA_CERTS=/run/ca-bundle.pem -e SSL_CERT_FILE=/run/ca-bundle.pem \
  --workdir /workspace/arbor-vitae arbor-browser-validation:20261016 sh -eu -c '
    mkdir -p /root/.pki/nssdb
    certutil -N -d sql:/root/.pki/nssdb --empty-password
    certutil -A -d sql:/root/.pki/nssdb -n environment-proxy -t "C,," -i /run/environment-proxy-ca.crt
    node --test tests/AI_CONNECTOR_004_hosted_public.mjs
  '
