# Kali3977 Dedicated Isolated Kali Linux Execution Runner
# Deploy as a SEPARATE isolated container/Cloud Run/GKE sandbox service.
# NEVER run untrusted player commands inside the main Kali3977 web application server.
FROM kalilinux/kali-rolling

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    git \
    python3 \
    python3-pip \
    nodejs \
    npm \
    iproute2 \
    dnsutils \
    whois \
    nmap \
    gcc \
    jq \
    file \
    binutils \
    xxd \
    openssl \
    unzip \
    procps \
    netcat-traditional \
    && rm -rf /var/lib/apt/lists/*

# Create unprivileged sandbox user (non-root UID 10001) and dedicated workspace directory
RUN groupadd -g 10001 kaliuser \
    && useradd -m -u 10001 -g 10001 -s /bin/bash kaliuser \
    && mkdir -p /var/lib/kali3977-workspaces \
    && chown kaliuser:kaliuser /var/lib/kali3977-workspaces \
    && chmod 0700 /var/lib/kali3977-workspaces

WORKDIR /opt/kali3977-runner
COPY package.json ./
RUN npm install --omit=dev
COPY server.mjs ./

# Keep runner application code root-owned and read-only so player shells cannot modify it
RUN chown -R root:root /opt/kali3977-runner \
    && chmod -R a-w /opt/kali3977-runner

USER kaliuser

ENV NODE_ENV=production
ENV PORT=8081
ENV TERMINAL_RUNNER_SHELL=/bin/bash
ENV TERMINAL_RUNNER_WORKSPACES_DIR=/var/lib/kali3977-workspaces

EXPOSE 8081

CMD ["node", "server.mjs"]
