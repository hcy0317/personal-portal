FROM node:22-alpine

# Zero external npm dependencies: pure Node.js 22 built-in modules + static frontend.
WORKDIR /app

RUN mkdir -p /app /data /data/extensions && chown -R node:node /app /data

COPY --chown=node:node *.mjs ./
COPY --chown=node:node site ./site/

ENV NODE_ENV=production \
    PORTAL_HOST=0.0.0.0 \
    PORTAL_PORT=8080 \
    PORTAL_DATA_DIR=/data \
    PORTAL_PROFILE=starter \
    PORTAL_AUTH_MODE=none

VOLUME ["/data"]

EXPOSE 8080

USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/actions/health', { signal: AbortSignal.timeout(4000) }).then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1));"]

CMD ["node", "server.mjs"]
