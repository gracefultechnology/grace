FROM node:26-bookworm-slim@sha256:0042e17d232a87a2cd485be1da7900fca4d10a4ad11b29e9285da1d2e54798c9
WORKDIR /app
ADD --checksum=sha256:90a6f1a7978a1b1b096dca6c57511ca48d3b8cf052f8e704baf358f34ea2f21b --chmod=444 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem rds-ca.pem
COPY . .
ENV NODE_ENV=production NODE_EXTRA_CA_CERTS=/app/rds-ca.pem
USER node
EXPOSE 8443
CMD ["node", "server.js"]
