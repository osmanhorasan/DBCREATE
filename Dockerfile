FROM node:22-bookworm-slim AS build

RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
COPY backend ./backend
COPY api-runtime ./api-runtime
COPY admin-runtime ./admin-runtime
COPY frontend ./frontend
COPY e2e ./e2e
COPY scripts ./scripts

RUN npm run install:all && npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV API_RUNTIME_HOST=0.0.0.0
ENV SQLITE_PATH=/data/nocode.db

COPY --from=build /app /app
RUN mkdir -p /data

EXPOSE 3000 3100 3200 5173
# Override command in compose. Default: Studio API.
CMD ["node", "backend/dist/server.js"]
