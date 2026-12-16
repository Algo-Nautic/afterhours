FROM node:22-bookworm-slim AS node_runtime
FROM ghcr.io/slskd/slskd:0.26.2
USER root
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
# yt-dlp standalone Linux build, pinned and checksum-verified (official release SHA2-256SUMS).
ARG YTDLP_VERSION=2026.12.12
ARG YTDLP_SHA256=57fb976d662123be366065e364f0f4a8924007c2988c7b1ca3b309201333cc7a
ADD https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp_linux /usr/local/bin/yt-dlp
RUN echo "${YTDLP_SHA256}  /usr/local/bin/yt-dlp" | sha256sum -c - && chmod 755 /usr/local/bin/yt-dlp
COPY --from=node_runtime /usr/local/bin/node /usr/local/bin/node
WORKDIR /afterhours
COPY --chown=1000:1000 ops-lite/publisher.mjs ops-lite/publisher.mjs
COPY --chown=1000:1000 ops-render/ ops-render/
USER 1000:1000
ENV NODE_ENV=production
EXPOSE 10000
ENTRYPOINT []
HEALTHCHECK NONE
CMD ["node","ops-render/server.mjs"]
