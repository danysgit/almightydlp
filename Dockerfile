FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ARG YTDLP_MIN_VERSION=2026.12.12

RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip tini ca-certificates gosu \
  && python3 -m pip install --upgrade --no-cache-dir --break-system-packages "yt-dlp[default,curl-cffi]>=${YTDLP_MIN_VERSION}" \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV PYTHONPATH=/app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY . .

RUN mkdir -p /config /config/cookies /config/tmp \
  && chown -R node:node /config \
  && chmod +x /app/docker/entrypoint.sh

# Prevent five-second DNS retries when a Docker NAT drops paired A/AAAA replies.
ENV RES_OPTIONS=single-request-reopen

EXPOSE 3000

ENTRYPOINT ["/usr/bin/tini", "--", "/app/docker/entrypoint.sh"]
CMD ["node", "server.js"]
