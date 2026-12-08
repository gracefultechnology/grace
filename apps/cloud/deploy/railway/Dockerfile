FROM node:26-bookworm-slim@sha256:0042e17d232a87a2cd485be1da7900fca4d10a4ad11b29e9285da1d2e54798c9
WORKDIR /app
COPY --chown=node:node server.js enclaveMigrate.js providerAdapter.js ./
COPY --chown=node:node migrations/ migrations/
ENV NODE_ENV=production ENCLAVE_ZONE_MODE=synthetic-pilot
USER node
CMD ["node", "server.js"]
