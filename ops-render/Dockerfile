FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node ops-lite/publisher.mjs ops-lite/publisher.mjs
COPY --chown=node:node ops-render/ ops-render/
USER node
ENV NODE_ENV=production
EXPOSE 10000
CMD ["node","ops-render/server.mjs"]
