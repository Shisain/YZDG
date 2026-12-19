# 部署到 Oracle Cloud Always Free（ARM）

目标：一台永久免费的 ARM 虚拟机，Docker 跑 `web`（Next.js + SQLite）+ `caddy`（自动 HTTPS）。

## 0. 前置

- Oracle Cloud 账号（注册需信用卡验证，免费额度不扣费）
- 一个域名（可选，但没有域名时 Turnstile 无法校验，见第 5 步）
- 仓库里的 `Dockerfile`、`docker-compose.yml`、`Caddyfile` 已就绪

## 1. 创建免费实例

1. 控制台 → Compute → Instances → Create instance
2. Image 选 **Ubuntu 24.04**（或 22.04），Shape 选 **VM.Standard.A1.Flex**（Ampere ARM），建议 2 OCPU / 12 GB（免费额度上限是 4 OCPU / 24 GB，可以拉满）
3. 保存自动生成的 **SSH 私钥**（`.key`），勾选 Assign a public IPv4 address
4. 创建后记下 **公网 IP**

> 热门区域偶尔提示 "out of capacity"，换可用域（AD-1/2/3）多试几次即可。

## 2. 放行端口

实例 → Subnet → Security List → Add Ingress Rules，放行：

- TCP 80（HTTP / 证书签发）
- TCP 443（HTTPS）
- TCP 22（SSH，装完可以收窄到自己的 IP）

## 3. 安装 Docker

```bash
ssh -i 你的私钥.key ubuntu@公网IP

sudo apt update && sudo apt install -y git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker          # 或者重新登录一次
docker version
```

## 4. 拉代码并配置

```bash
sudo mkdir -p /opt/yzdg && sudo chown $USER /opt/yzdg
git clone https://github.com/Shisain/YZDG.git /opt/yzdg
cd /opt/yzdg

cp .env.example .env
nano .env
```

`.env` 至少要改这几项：

```env
ADMIN_TOKEN="换一个足够长的口令"
IP_HASH_SALT="随便一串 32 位随机字符"
COOKIE_SECURE="true"                      # 有 HTTPS 时必须 true

NEXT_PUBLIC_TURNSTILE_SITE_KEY="0x4AAAAAAA..."
TURNSTILE_SECRET_KEY="0x4AAAAAAA..."

SITE_ADDRESS="yzdg.example.com"           # 没有域名就留空
```

说明：

- `DATABASE_URL` 不用改，`docker-compose.yml` 会覆盖成 `file:/data/dev.db`（映射到宿主机 `/opt/yzdg/data`，容器重建不丢）
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` 是**构建参数**，改了之后必须 `--build` 重新构建，光重启容器不生效

## 5. 域名

Turnstile 校验依赖 Hostname，纯 IP 过不了，所以建议配域名：

- **有域名**：把 `A` 记录指向实例公网 IP，`SITE_ADDRESS` 填该域名，Caddy 会自动申请 Let's Encrypt 证书
- **没有域名**：可以用免费通配解析，例如 `sslip.io` —— 公网 IP 是 `152.67.1.2`，就把 `SITE_ADDRESS` 写成 `152-67-1-2.sslip.io`，同样能拿到有效证书，然后把这个 hostname 加进 Turnstile widget
- 域名托管在 Cloudflare 时，**代理状态先关掉（灰色云）**，避免和 Caddy 的证书签发冲突

配好后回到 Cloudflare → Turnstile → 你的 widget → Hostnames，把 `yzdg.example.com` 加进去。

## 6. 启动

```bash
cd /opt/yzdg
docker compose up -d --build
docker compose ps
docker compose logs -f web
```

首次构建在 ARM 上大约 3–6 分钟（要 `npm ci` + `next build`）。看到 `✓ Ready` 后：

```bash
curl -I http://127.0.0.1:3000/api/me     # 200
```

浏览器打开 `https://你的域名/`，管理页 `/admin` 输入 `ADMIN_TOKEN` 即可。

## 7. 日常运维

```bash
# 更新代码
cd /opt/yzdg && git pull && docker compose up -d --build

# 看日志
docker compose logs -f --tail=200 web

# 手动清理过期数据
docker compose exec web npx tsx scripts/cleanup.ts

# 导出点歌链接
docker compose exec web npx tsx scripts/export-urls.ts
```

数据库备份（宿主机的 `data/dev.db`，加到 crontab）：

```bash
mkdir -p /opt/yzdg/backup
crontab -e
# 每天 04:10 备份，保留 14 天
10 4 * * * cp /opt/yzdg/data/dev.db /opt/yzdg/backup/dev-$(date +\%F).db && find /opt/yzdg/backup -name 'dev-*.db' -mtime +14 -delete
```

> 想更严谨可用 `docker compose exec -T web node -e "..."` 配合 SQLite 在线备份，或直接迁到 Postgres——本项目只改 `prisma/schema.prisma` 的 `provider` 即可。

## 8. 几个坑

- **不要多副本**：`node-cron` 会重复执行，限流是进程内 `Map`，"每人每周期一次"依赖单实例。保持 `docker compose up` 的单容器即可。
- **IPv6**：代码里 Cloudflare 校验已强制 IPv4（Oracle 默认可能分配 IPv6，但到 Cloudflare 的 IPv6 经常不通）。
- **证书失败**：多半是 80/443 没放行，或 Cloudflare 小云朵开着。看 `docker compose logs caddy`。
- **隐私**：`data/` 和 `.env` 都已在 `.gitignore` 里，别误提交。
