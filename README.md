# 职引

证据驱动的 AI 求职工作台。当前版本实现职业建档、来源岗位库、岗位雷达、诊断改写、多角色 Agent 会诊、模拟面试和投递台账。

## 技术栈

- 前端：纯 HTML、CSS、JavaScript
- 后端：Node.js 20+、Express
- 数据：华为云 RDS MySQL（可选）、华为云 Redis（可选）
- AI：华为云 MaaS（可选）、本地确定性规则（默认）
- 图片识别：华为云 OCR（需配置）

## 快速启动

```bash
npm install
cp .env.example .env
npm start
```

Windows 可手动复制 `.env.example` 为 `.env`。访问 `http://localhost:3000`。

默认 `AI_PROVIDER=mock`，只用于演示规则诊断，不模拟真实招聘数据。档案、面试和投递台账默认保存在内存，重启后清除；简历草稿保存在当前浏览器。

## 中文岗位自动搜索

打开工作台、保存职业档案或点击“刷新”时，系统会按目标岗位并行查询腾讯招聘和百度招聘的公开岗位数据，自动同步中文岗位名称、地点、岗位职责和任职要求。单个来源失败不会影响其他来源。

也可以手动生成中文岗位快照：

```bash
npm run import:jobs
```

生成：

- `corpus/jds/chinese-jobs.json`：带原始链接、来源和采集时间的中文岗位快照。
- `server/sql/seed.chinese-jobs.sql`：对应的真实岗位 SQL 种子。

岗位是否仍开放、要求和地点是否变化，均以腾讯或百度招聘原始页面为准。接口失败或没有匹配岗位时不会生成替代数据。

## 核心命令

```bash
npm run dev
npm run check
npm test
npm run import:jobs
```

## 云服务配置

复制 `.env.example` 后按需填写：

- MaaS：`AI_PROVIDER=maas`、`MAAS_CHAT_URL`、`MAAS_API_KEY`、`MAAS_MODEL`。`MAAS_CHAT_URL` 应填写实际的完整对话接口地址。
- OCR：`OCR_ENDPOINT`、`OCR_AUTH_TOKEN`。生产环境应通过正式鉴权流程获取令牌，不要硬编码。
- RDS：`MYSQL_ENABLED=true` 及连接信息，先执行 `server/sql/init.sql` 和真实岗位种子；旧库按需执行 `server/sql/migrate_20261201_persistence.sql`。开启后投递台账、诊断记录、会诊记录、面试会话、简历版本均落库，未开启时退回内存存储。
- Redis：`REDIS_ENABLED=true` 及连接信息，用于诊断结果缓存。

MaaS 不可用时，`AI_FALLBACK_MOCK=true` 会明确提示并降级为规则结果。密钥不能提交到仓库。

## API

统一返回：

```json
{ "code": 0, "data": {}, "message": "success" }
```

主要接口：

```text
GET    /api/health
GET    /api/jds
GET    /api/jds/:id
POST   /api/jds/search
POST   /api/jds/radar
POST   /api/profile
GET    /api/profile/:userId
POST   /api/diagnose
GET    /api/diagnose/history
POST   /api/rewrite
POST   /api/resume/format
POST   /api/resume/versions
GET    /api/resume/versions
POST   /api/ocr-jd
POST   /api/consultations
GET    /api/consultations/:id
POST   /api/interviews
POST   /api/interviews/:id/answers
GET    /api/interviews/:id/report
GET    /api/applications
POST   /api/applications
PATCH  /api/applications/:id
```

示例见 `api-test.http`，部署见 `docs/deploy.md`，自测见 `docs/test.md`。

## 页面截图

先启动服务，再在另一个终端执行：

```bash
npx playwright install chromium
npm run screenshots
```

脚本自动截取工作台、诊断结果和改写结果，输出到 `docs/screenshots/`。截图使用明确标注的测试简历和岗位库中的真实来源 JD。

## 当前边界

- 本项目是比赛 MVP，不包含生产级账号认证和自动投递。
- 面试本地规则只评估回答完整度，配置 MaaS 后才进行语义评估。
- 岗位适配分是参考值，不代表企业 ATS 或录用结果。
- 当前自动搜索接入腾讯招聘官网、百度招聘官网、网易招聘官网、美团招聘官网四个来源，尚未覆盖全部行业和招聘平台。
- 字节跳动、阿里巴巴官网接口需额外签名或返回 403，京东、小米官网列表需登录或为前端渲染，因此暂未接入。
- BOSS直聘、智联招聘、前程无忧、猎聘未发现面向个人开发者的公开岗位查询接口，因此不使用爬虫或模拟登录聚合。
- RDS 建表与读写适配已完成，投递台账、诊断历史、会诊记录、面试会话和简历版本在 `MYSQL_ENABLED=true` 时落库；未配置数据库时自动使用内存存储，仅适合本地演示。
- MaaS、OCR、RDS、Redis 需要在配置真实华为云凭据后完成联调验收。