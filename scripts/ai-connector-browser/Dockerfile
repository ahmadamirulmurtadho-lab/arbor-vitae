FROM debian:trixie-slim
RUN --mount=type=secret,id=proxy_ca,required=true \
    apt-get -o Acquire::https::CaInfo=/run/secrets/proxy_ca update && \
    apt-get -o Acquire::https::CaInfo=/run/secrets/proxy_ca install -y --no-install-recommends chromium libnss3-tools nodejs ca-certificates && \
    rm -rf /var/lib/apt/lists/*
