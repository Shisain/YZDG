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

