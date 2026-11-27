# 毕业典礼 QR Code 签到及舞台管理系统 · 后端

Node.js 原生 `http` + 内置 `node:sqlite`，零第三方依赖。提供认证、参与者管理、签到、舞台队列、统计、SSE 实时推送。

## 运行

```bash
node src/server.js        # 或 npm start，默认 http://localhost:3000
```

服务启动时会自动建表；若为空库会自动写入种子数据（60 名参与者 + 3 个账号）。
数据库文件：`data/grad2026.db`（单文件持久化，重启后数据保留；当前含 62 名参与者、3 个账号）。可通过环境变量 `DB_FILE` 指定其他库文件。

可选命令：
```bash
npm run db:init     # 仅建表
npm run db:seed     # 重置为测试数据
npm run db:test     # 数据层防重测试（8 项）
node src/api_test.js # API 集成测试（19 项，覆盖认证/权限/签到/队列/SSE）
```

## 数据库设计

| 表 | 用途 | 关键约束 |
|---|---|---|
| `users` | 管理员 / 签到员 / 舞台员账号 | `username UNIQUE`；`role CHECK (admin,entry,stage)` |
| `participants` | 参与者资料与状态 | `unique_code UNIQUE`；`stage_status CHECK` 五状态；`checkin_by` 外键 |
| `sessions` | 登录会话 | `token PRIMARY KEY`；`user_id` 外键 |
| `audit_log` | 状态变更审计 | 记录操作人、动作、时间 |

`stage_status` 五状态：`registered → checked_in → waiting → on_stage → done`。

### 防重与一致性（核心逻辑在后端，不靠前端禁用按钮）

1. **唯一约束**：`unique_code UNIQUE` 防止重复编号与重复二维码。
2. **条件 UPDATE**：签到用 `WHERE stage_status='registered'`，入队用 `WHERE stage_status='checked_in'`；并发下只有一次操作命中（`changes===0` 即冲突返回 409）。
3. **事务包裹**：签到、入队、呼叫、完成均在 `BEGIN IMMEDIATE` 事务中，失败回滚。
4. **单人在台索引**：`CREATE UNIQUE INDEX ... WHERE stage_status='on_stage'` 数据库层面保证同时最多一人在台上。
5. **审计日志**：每次状态变更写入 `audit_log`，可追溯操作人员与时间。

## API 一览

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/login` | 公开 | 登录，返回 token |
| POST | `/api/register` | 公开 | 落地页自助领码（同邮箱幂等） |
| GET | `/api/display` | 公开 | 大屏初始状态 |
| GET | `/api/events` | 公开 | SSE 实时状态推送 |
| GET | `/api/me` / POST `/api/logout` | 登录 | 会话 |
| GET | `/api/participants?search=&status=` | admin | 列表/搜索/筛选 |
| POST | `/api/participants` / PUT `/api/participants/:id` | admin | 新增/编辑 |
| GET | `/api/lookup/:code` | entry/stage | 扫码查询 |
| POST | `/api/checkin` | entry | 签到 |
| POST | `/api/stage/join` | stage | 加入队列 |
| POST | `/api/stage/call` | stage | 呼叫下一位 |
| POST | `/api/stage/complete` | stage | 确认完成 |
| GET | `/api/queue` / `/api/stats` | stage / 登录 | 队列 / 统计 |

## 测试账号

| 用户名 | 密码 | 角色 |
|---|---|---|
| admin | admin123 | 管理员 |
| entry | entry123 | 签到工作人员 |
| stage | stage123 | 舞台工作人员 |

密码 Demo 用 SHA-256；生产环境应改用 bcrypt / argon2。

## 测试结论

- `db:test` 8 项：无效码、重复签到、未签到入队、重复入队、未完成就呼叫、重复编号、双人在台——全部拒绝。
- `api_test.js` 19 项：登录、错误密码、未登录拦截、角色越权、搜索筛选、领码幂等、签到、重复签到、入队、呼叫、完成、统计、大屏——全部通过。
