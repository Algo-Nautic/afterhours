FROM node:22-bookworm-slim AS node_runtime
FROM ghcr.io/slskd/slskd:0.26.2
USER root
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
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
