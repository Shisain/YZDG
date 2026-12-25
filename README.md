# 衍中点歌

内部点歌投票 Web 应用。技术栈：

- Next.js 14 App Router + TypeScript
- Tailwind CSS
- ECharts 饼图
- Prisma + SQLite 原型，兼容 PostgreSQL
- Zod 校验
- node-cron 定时清理
- 匿名 httpOnly cookie 用户识别
- 管理员 Bearer Token 鉴权
- Cloudflare Turnstile 人机验证（可选启用）

> 仅用于内部合规点歌与播放。下载行为需遵守版权和平台规则。

## 本地启动

```bash
cp .env.example .env
npm install
npm run prisma:migrate
npm run dev
```

打开：

- 首页：http://localhost:3000
- 管理页：http://localhost:3000/admin

如果 `npm install` 后 Prisma Client 未生成：

```bash
npm run prisma:generate
```

## 环境变量

```env
DATABASE_URL="file:./dev.db"
ADMIN_TOKEN="change-me-admin-token"
ADAPTER_MODE="mock" # mock | real
IP_HASH_SALT="change-me-random-salt"
ALLOW_SELF_VOTE="true"
ENABLE_CRON="true"
# Cloudflare Turnstile 人机验证：两个都填才启用，留空则跳过
# NEXT_PUBLIC_TURNSTILE_SITE_KEY="0x4AAAAAAA..."
# TURNSTILE_SECRET_KEY="0x4AAAAAAA..."
# 可选：通过 http://内网 IP 部署时设为 false，否则 Secure Cookie 不会被浏览器保存
# COOKIE_SECURE="false"
```

## Mock 模式

默认 `ADAPTER_MODE=mock`，使用 Mock 搜索适配器：

- 不访问第三方接口
- 不伪造真实可播放链接
- 搜索会返回网易/B站 Mock 条目，可用于完整走通“搜索 -> 发起投票 -> 投票 -> 饼图 -> 管理员解析”流程
- 管理员解析 URL 在 Mock 模式返回 `url: null` 和提示命令

## 真实 API 模式

设置：

```env
ADAPTER_MODE="real"
# 可选
NETEASE_API_BASE="https://music.163.com"
BILIBILI_API_BASE="https://api.bilibili.com"
```

说明：

- 网易搜索使用公开搜索接口；解析返回网易外链播放地址。
- B站搜索使用公开搜索接口；解析会尝试获取公开视频/音频流，失败时返回页面链接。
- 第三方公开接口可能变更或限流；如平台要求官方 API 或 Cookie，请只在服务端环境变量中配置并在适配器中接入。
- 不要绕过登录、付费、DRM 或访问控制。
- 前端不会接触任何第三方 Cookie 或密钥。

## 管理员配置

在 `.env` 设置：

```env
ADMIN_TOKEN="your-strong-token"
```

管理页输入 Token 后可：

- 查看全部歌曲及当前票数
- 解析歌曲 URL
- 手动清理过期数据

命令行示例：

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  http://localhost:3000/api/admin/songs

curl -X POST http://localhost:3000/api/admin/resolve-url \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"platform":"netease","sourceId":"123456"}'

curl -X POST http://localhost:3000/api/admin/cleanup \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

## yt-dlp 示例

管理员接口会返回 `ytDlpCommand`，例如：

```bash
yt-dlp -o "%(title)s.%(ext)s" "https://www.bilibili.com/video/BVxxxx"
```

项目本身不负责线下下载，只返回 URL 和命令示例。请自行遵守版权和平台规则。

## 人机验证（Cloudflare Turnstile）

作用于两处：**发起点歌**、**管理页操作**（查看歌曲 / 解析 URL / 清理数据）。搜索和投票不加验证。

### 启用步骤

1. 打开 https://dash.cloudflare.com/ → Turnstile → Add widget，添加你的域名（本地调试可加 `localhost`）。
2. 把拿到的两个密钥写进 `.env`：

```env
NEXT_PUBLIC_TURNSTILE_SITE_KEY="0x4AAAAAAA..."   # 站点密钥，会打进前端
TURNSTILE_SECRET_KEY="0x4AAAAAAA..."             # 服务端密钥，只在服务端使用
```

3. 重新构建并启动：`npm run build && npm run start`（`NEXT_PUBLIC_*` 在**构建时**内联，改了必须重建；`npm run dev` 每次启动会重新编译，无需手动重建）。

### 行为说明

- 只配置 `TURNSTILE_SECRET_KEY` 而前端缺少 site key（或反之）视为配置错误：接口直接 500 `TURNSTILE_MISCONFIGURED`，不会静默放行。
- 两个都不配置时跳过校验，仅服务端打一条告警日志，方便离线开发。
- 缺少或过期的 token 返回 400 `TURNSTILE_REQUIRED`，校验不通过返回 400 `TURNSTILE_FAILED`，Cloudflare 不可达返回 503 `TURNSTILE_UNAVAILABLE`。
- Turnstile 的 token **一次性**：每次提交成功后前端自动重置控件，管理页每次操作前需重新验证。
- 服务端校验用 `node:https` 强制 IPv4 并在失败时重试一次；某些网络 IPv6 不通时，`fetch` 会卡在 AAAA 记录上导致连接超时。
- 若站点部署在内网、浏览器访问不到 `challenges.cloudflare.com`，控件会提示加载失败，此时应改为只依赖 Bearer Token + 限流。

## 清理任务
手动清理：

```bash
npm run cleanup
```

定时清理：

- `ENABLE_CRON=true` 时，`instrumentation.ts` 每天 03:00 调用 `cleanupExpired()`。
- 所有业务查询也会过滤 `expiresAt > now`，所以即使清理任务未运行，过期数据也不会展示或参与投票。

## 数据规则

- Song 写入时 `expiresAt = createdAt + 30 天`。
- Vote 写入时 `expiresAt = createdAt + 30 天`。
- 用户每 30 天周期最多发起 1 次点歌。
- 用户每 30 天周期最多投票 1 次。
- 同一 `platform + sourceId` 或标准化歌名在未过期候选歌曲中不可重复发起。
- 默认允许投给自己发起的歌曲；设置 `ALLOW_SELF_VOTE=false` 可禁止。
- `cycleId` 使用每 30 天一个固定周期开始日，配合未过期查询和唯一约束共同防重。
- 数据库层对 `(platform, sourceId, cycleId)` 和 `(normalizedTitle, cycleId)` 建有唯一索引，作为并发写入的兜底；按周期而不是全局唯一，避免过期数据未清理时永久阻止重新发起。

## PostgreSQL 切换

修改 `prisma/schema.prisma`：

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

然后设置 PostgreSQL 的 `DATABASE_URL`，重新执行：

```bash
npx prisma migrate dev --name init
```

## 部署

支持本地直接部署（Windows 下提供 **PowerShell** 与 **Git Bash** 两种方案）以及容器部署（见 [DEPLOY.md](./DEPLOY.md)）。

### 前置条件

- Node.js 20 及以上（推荐 22 LTS）与 npm
- Git
- 一个可用的 WorkBuddy 云数据库：账号、会话、点歌与投票数据均通过云端 RPC 读写。首次使用前在云端数据库执行一次 `prisma/cloud_rpc.sql`（新增审核字段与管理员表、开启行级安全策略，并把文件中的密钥哈希占位符替换为 `YZ_CLOUD_RPC_SECRET` 的 SHA-256 十六进制值）

### 配置环境变量

无论用哪种方式，先把 `.env.example` 复制为 `.env` 并填写：

```env
# 必填：WorkBuddy 云数据库（仅服务端使用，前端不可见）
WORKBUDDY_CLOUD_ENDPOINT="https://你的云数据库接口地址"
WORKBUDDY_CLOUD_OAUTH_RELAY="https://你的 OAuth 中转地址"
WORKBUDDY_CLOUD_PUBLISHABLE_KEY="wbpk_xxx"
YZ_CLOUD_RPC_SECRET="与服务端 RPC 校验一致的口令"

# 可选
ADAPTER_MODE="real"                      # mock | real
ALLOW_SELF_VOTE="true"                   # 是否允许投给自己发起的歌
ENABLE_CRON="true"                       # 每日 03:00 定时清理
NEXT_PUBLIC_SHARE_CODE="xxx"             # 访问链接末尾的 sharecode，不设置则不附加
NEXT_PUBLIC_TURNSTILE_SITE_KEY="0x4AAAAAAA..."
TURNSTILE_SECRET_KEY="0x4AAAAAAA..."
COOKIE_SECURE="false"                    # 用 http://内网IP 访问时必须为 false，否则登录 Cookie 不会保存
```

> - `WORKBUDDY_CLOUD_ENDPOINT`、`WORKBUDDY_CLOUD_PUBLISHABLE_KEY`（必须以 `wbpk_` 开头）等缺少时，`npm run build` 收集页面数据阶段就会报 `WorkBuddyCloudConfigError`，登录与数据接口也会返回“云服务配置缺失”。**这些变量必须在构建前配置好。**
> - `NEXT_PUBLIC_*` 会在构建时内联进前端，修改后必须重新执行 `npm run build`。

### 方案一：PowerShell（Windows）

一键脚本（仓库自带 `start-windows.bat`，会切换 npm 源到 npmmirror 并依次执行安装、构建、启动）：

```powershell
.\start-windows.bat
```

手动部署步骤：

```powershell
git clone https://github.com/Shisain/YZDG.git
Set-Location YZDG

Copy-Item .env.example .env
notepad .env                       # 按上一节填写环境变量

# 可选：国内网络先切 npm 镜像源
npm config set registry https://registry.npmmirror.com

npm install
npm run build                      # 生成 Prisma Client、应用数据库迁移并构建 Next.js
npm run start                      # 默认 http://localhost:3000，管理页 /admin
```

可以在 PowerShell 中生成随机口令与盐值并写回 `.env`：

```powershell
$adminToken = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })
$salt = [guid]::NewGuid().ToString('N')
(Get-Content .env -Raw).Replace('change-me-admin-token', $adminToken).Replace('change-me-random-salt', $salt) | Set-Content .env -Encoding UTF8
```

后台常驻运行（关闭窗口后服务继续运行，日志写入 `server.log`）：

```powershell
Start-Process cmd -ArgumentList '/c', 'npm run start >> server.log 2>&1' -WindowStyle Hidden
```

自定义端口与局域网访问（防火墙规则需在管理员 PowerShell 中执行）：

```powershell
$env:PORT = 3001; npm run start
New-NetFirewallRule -DisplayName "YZDG 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
```

更新代码：

```powershell
git pull
npm install
npm run build
# 结束旧的 node 进程后重新 npm run start
```

> 如果后续执行 `.ps1` 脚本提示“禁止运行脚本”，先执行一次：`Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`。

### 方案二：Git Bash

```bash
git clone https://github.com/Shisain/YZDG.git
cd YZDG

cp .env.example .env
openssl rand -hex 20               # 生成后填到 .env 的 ADMIN_TOKEN
openssl rand -hex 16               # 生成后填到 .env 的 IP_HASH_SALT
notepad .env                       # 按上一节填写环境变量

# 可选：国内网络先切 npm 镜像源
npm config set registry https://registry.npmmirror.com

npm install
npm run build                      # 生成 Prisma Client、应用数据库迁移并构建 Next.js
npm run start                      # 默认 http://localhost:3000，管理页 /admin
```

后台常驻运行与自定义端口：

```bash
PORT=3001 nohup npm run start > server.log 2>&1 &
tail -f server.log                 # 查看启动日志
curl -I http://127.0.0.1:3001/login
```

停止后台服务：

```bash
kill %1                            # 或 netstat -ano | grep 3000 找到 PID 后执行 taskkill //F //PID <PID>
```

更新代码：

```bash
git pull && npm install && npm run build
# 然后重启 npm run start
```

### 方案三：Docker / 云服务器（可选）

仓库自带 `Dockerfile`、`docker-compose.yml` 与 `Caddyfile`（适配 Oracle Cloud Always Free ARM 实例）。`.env` 中填写好 WorkBuddy 云数据库等变量后：

```bash
cp .env.example .env
docker compose up -d --build
```

完整步骤（实例创建、端口放行、域名与 Turnstile 配置、备份、更新）见 [DEPLOY.md](./DEPLOY.md)。

### 常见问题

- **构建报 `WorkBuddyCloudConfigError`**：`.env` 缺少 `WORKBUDDY_CLOUD_ENDPOINT`、`WORKBUDDY_CLOUD_PUBLISHABLE_KEY`（必须以 `wbpk_` 开头）等云数据库变量，补全后重新构建。
- **页面能打开但登录/数据接口报“云服务配置缺失”**：`.env` 中 `WORKBUDDY_*` 或 `YZ_CLOUD_RPC_SECRET` 未配置完整，补全后重启服务。
- **修改 `NEXT_PUBLIC_*` 后不生效**：`NEXT_PUBLIC_*` 在构建时内联，需重新执行 `npm run build`。
- **通过局域网 IP 访问时登录状态丢失**：把 `.env` 的 `COOKIE_SECURE` 设为 `"false"`。
- **Prisma Client 未生成**：执行 `npm run prisma:generate`（`npm run build` 已自动包含该步骤）。
- **端口被占用**：PowerShell 用 `$env:PORT = 3001; npm run start`，Git Bash 用 `PORT=3001 npm run start`。

## 验收清单

- [ ] 用户可搜索并成功发起一次点歌，第二次被拒绝。
- [ ] 同一歌曲 30 天内不能重复发起。
- [ ] 用户可投票一次，第二次被拒绝。
- [ ] 投票区和饼图实时反映票数。
- [ ] 饼图只显示前 15。
- [ ] 管理员凭 token 可查看歌曲并获取 URL。
- [ ] 过期数据不显示，清理任务可删除过期数据。
- [ ] 前端无第三方密钥泄露。
- [ ] 项目可 `npm install && npm run dev` 启动。

## 作者与仓库

- GitHub：https://github.com/Shisain/YZDG
- 邮箱：Zain1300811385@outlook.com

