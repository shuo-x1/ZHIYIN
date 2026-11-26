# 华为云 ECS 部署

## 1. 准备资源

- 一台可联网的 ECS，安装 Docker。
- RDS MySQL：创建数据库账号，限制安全组仅允许 ECS 私网访问。
- Redis：按需创建，使用私网地址和强密码。
- MaaS：准备实际模型名称、API Key 和完整对话接口地址。
- OCR：准备实际识别接口和有效鉴权令牌。

不要在安全组中向公网开放 MySQL、Redis 或 3000 端口。公网入口建议使用 80/443 的 Nginx。

## 2. 初始化 RDS

```bash
mysql -h <RDS_HOST> -u <USER> -p < server/sql/init.sql
mysql -h <RDS_HOST> -u <USER> -p zhiyin < server/sql/seed.chinese-jobs.sql
```

种子文件由 `npm run import:jobs` 联网生成，不使用虚构岗位。若数据库已是旧版结构，按顺序执行迁移脚本：`server/sql/migrate_20261121_profile_options.sql`（档案岗位大类字段）、`server/sql/migrate_20261201_persistence.sql`（投递台账 `job_title`、会诊记录 `provider`/`diagnosis_json`）、`server/sql/migrate_20261202_drop_jd_fk.sql`（移除到 `jds` 的外键，允许在线岗位与粘贴 JD 直接落库）。

开启 `MYSQL_ENABLED=true` 后，投递台账、诊断记录、会诊记录、面试会话和简历版本都会写入对应的业务表；未开启时自动退回内存存储，便于本地无库演示。

## 3. 配置环境

```bash
cp .env.example .env
```

填写生产配置，至少检查：

```text
NODE_ENV=production
AI_PROVIDER=maas
MAAS_CHAT_URL=<完整对话接口>
MAAS_API_KEY=<密钥>
MAAS_MODEL=<模型>
MYSQL_ENABLED=true
MYSQL_HOST=<RDS私网地址>
MYSQL_DATABASE=zhiyin
MYSQL_USER=<账号>
MYSQL_PASSWORD=<密码>
REDIS_ENABLED=true
REDIS_HOST=<Redis私网地址>
REDIS_PASSWORD=<密码>
OCR_ENDPOINT=<完整识别接口>
OCR_AUTH_TOKEN=<有效令牌>
```

`.env` 不得进入镜像或代码仓库。OCR 令牌具有有效期，生产环境需要替换为可自动续期的正式鉴权方案。

## 4. 构建并运行

```bash
docker build -t zhiyin:latest .
docker run -d --name zhiyin --restart unless-stopped --env-file .env -p 127.0.0.1:3000:3000 zhiyin:latest
curl http://127.0.0.1:3000/api/health
```

## 5. Nginx 入口

将 80/443 反向代理到 `127.0.0.1:3000`，配置 HTTPS、上传大小限制和访问日志。日志不得记录完整简历或密钥。

## 6. 更新岗位快照

在允许访问公开来源的环境中运行：

```bash
npm run import:jobs
```

审核来源、正文与采集时间后，再更新镜像或将种子导入 RDS。不要将采集任务设置为高频请求，不应绕过验证码、登录或反爬限制。

## 7. 上线检查

- `/api/health` 返回正常，来源岗位数符合预期。
- MaaS、RDS、Redis、OCR 分别验证失败提示。
- 新建档案、选择岗位、诊断、改写、会诊和面试完整走通。
- 重启后 RDS 数据仍存在。
- 浏览器无法读取任何云服务密钥。