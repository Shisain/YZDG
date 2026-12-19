# syntax=docker/dockerfile:1

# Oracle Cloud Always Free 是 ARM (aarch64)，镜像直接在该机器上构建，Prisma 会自动取 arm64 引擎。
FROM node:22-bookworm-slim

WORKDIR /app

# Prisma 需要 openssl；curl 供 healthcheck 使用
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

ENV NEXT_TELEMETRY_DISABLED=1

# 先只拷贝依赖清单，利用 Docker 层缓存
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .

# 镜像里没有 .env，构建期给个占位 URL，避免 prisma 在 page data 收集阶段报缺少环境变量。
# 运行时由 docker-compose 覆盖成 file:/data/dev.db
ENV DATABASE_URL="file:/tmp/build.db"

# NEXT_PUBLIC_* 在构建时内联，改了必须重新构建镜像
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY

RUN npx prisma generate && npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# 启动前先应用迁移（幂等），再起 Next
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
