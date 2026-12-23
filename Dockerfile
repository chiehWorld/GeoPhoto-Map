FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run lint && npm run build && \
    npx tsc server.ts --esModuleInterop --module ESNext --moduleResolution node --target ESNext --outDir dist-server --skipLibCheck && \
    npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends libimage-exiftool-perl && \
    rm -rf /var/lib/apt/lists/* && mkdir -p thumbnails data photos photos_external
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server/server.js ./
COPY package.json config.json ./
EXPOSE 3000
CMD ["node", "server.js"]
