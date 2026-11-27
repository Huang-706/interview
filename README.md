# 毕业典礼 QR Code 签到及舞台管理系统

> Event Check-in & Stage Management System · 全栈面试 Demo

为每位毕业生生成专属二维码,工作人员用手机浏览器扫码完成**签到 → 候场 → 上台**全流程,舞台大屏实时同步显示。支持多设备同时操作、数据一致、防重复、权限控制。

---

## 一、技术栈

| 层 | 技术 | 说明 |
|---|---|---|
| 前端 | Vue 3 + Vite + Vue Router | 5 个单页应用,手机/电脑自适应 |
| 后端 | Node.js 原生 `http` | 零框架、零第三方依赖,逻辑透明可解释 |
| 数据库 | SQLite(Node.js 22 内置 `node:sqlite`) | 单文件持久化,无需安装数据库服务 |
| 实时 | SSE(EventSource) | 大屏自动刷新,无需轮询 |
| 二维码 | qrcode(本地 vendor) | 领码页生成专属二维码 |

**为什么不用 MySQL?** 限时面试中,装服务、建库、配账号要花 20 分钟且容易踩坑(如 ERROR 1045);SQLite 一个文件搞定,事务和唯一约束一应俱全,交付时把 `.db` 文件一起给即可。

---

## 二、目录结构

```
Interview-vue/
├── event-checkin/               # 后端
│   ├── schema.sql               # 数据库表结构(4 张表 + 约束 + 索引)
│   ├── data/
│   │   └── grad2026.db          # 持久化数据库(3 账号 + 62 参与者)
│   └── src/
│       ├── db.js                # 连接初始化、事务兼容层
│       ├── server.js            # HTTP 服务 + 全部 API + SSE
│       ├── seed.js              # 测试数据生成
│       ├── api_test.js          # API 集成测试(19 项)
│       └── services/
│           ├── participants.js  # 核心业务逻辑(签到/队列/呼叫/完成)
│           └── __test__.js      # 数据层测试(8 项)
└── interview_front/             # 前端
    └── src/
        ├── api.js               # 请求封装 + 全局登录状态
        ├── router/index.js      # 5 个页面路由
        ├── components/
        │   ├── LoginBox.vue     # 登录框(按角色自动跳转)
        │   └── TopNav.vue       # (备用,当前未启用)
        ├── composables/useScanner.js  # 摄像头扫码封装
        └── views/
            ├── ClaimView.vue    # 领码落地页
            ├── AdminView.vue    # 管理后台 + Dashboard
            ├── EntryView.vue    # 签到台
            ├── StageView.vue    # 舞台管理
            └── DisplayView.vue  # 舞台大屏
```

---

## 三、快速启动

### 前置要求

- Node.js **22+**(需内置 `node:sqlite`)
- 前端依赖已随项目提供(`node_modules` 已就位);若在有网环境可 `npm install`

### 1. 启动后端(终端 A)

```bash
cd event-checkin
node src/server.js        # 默认 http://localhost:3000
```

服务启动会自动建表;空库时自动写入种子数据。数据库文件 `data/grad2026.db`,重启后数据保留。

### 2. 启动前端(终端 B)

```bash
cd interview_front
npm run dev               # 默认 http://localhost:5173
```

Vite 已配置 `/api` 代理到 `http://localhost:3000`。
若报端口锁冲突(已有服务在跑),直接刷新浏览器即可;如需重启:

```bash
npm run dev -- --bypass-lock
```

### 3. 打开浏览器

访问 `http://localhost:5173` 即可看到领码落地页。

---

## 四、测试账号

| 角色 | 用户名 | 密码 | 登录后跳转 |
|---|---|---|---|
| 管理员 | `admin` | `admin123` | `/admin` 管理后台 |
| 签到员 | `entry` | `entry123` | `/entry` 签到台 |
| 舞台员 | `stage` | `stage123` | `/stage` 舞台管理 |

登录后按身份自动跳转到对应页面。参与者无需登录,凭二维码/编号即可。

---

## 五、功能页面

| 路由 | 使用者 | 功能 |
|---|---|---|
| `/` | 学生 | 填姓名邮箱领取专属二维码,同邮箱幂等(重复提交返回同一个码) |
| `/admin` | 管理员 | 登录、六项统计 Dashboard、搜索/状态筛选、新增/编辑参与者 |
| `/entry` | 签到员 | 摄像头扫码或手动输入编号、核对资料、确认签到、防重复 |
| `/stage` | 舞台员 | 扫码入队、按加入时间排队、呼叫下一位、确认完成 |
| `/display` | 投影大屏 | 全屏显示当前上台者姓名编号,SSE 自动更新,显示连接状态 |

**扫码说明**:使用浏览器原生 `BarcodeDetector` 调摄像头(Chrome/Android 支持);iOS Safari 等不支持时提示改用手动输入编号(需求本身要求的兜底能力)。扫码须在 `localhost` 或 HTTPS 下使用。

---

## 六、现场演示流程

1. **领码**:打开 `/`,填 `林思远` / `lin.siyuan@grad2026.com` → 得到编号 `GRAD-2026-062`;再提交一次验证幂等
2. **管理**:`admin/admin123` 登录 → 看 Dashboard 统计 → 搜索刚登记的人
3. **签到**:`entry/entry123` 登录 → 手动输入 `GRAD-2026-062` → 核对 → 确认签到 → 再签一次看 409 拦截
4. **舞台**:`stage/stage123` 登录 → 输入编号入队 → 呼叫下一位 → 台上有人时再呼叫看冲突
5. **大屏**:切到 `/display`,姓名和数字没刷新就自动变了(SSE 实时推送)

**演示技巧**:把大屏页留在另一个标签页,每操作一步切过去看变化,直观展示实时同步。

---

## 七、数据库设计

| 表 | 用途 | 关键约束 |
|---|---|---|
| `users` | 三类工作人员账号 | `username UNIQUE`;`role CHECK (admin,entry,stage)` |
| `participants` | 参与者资料与状态 | `unique_code UNIQUE`;`stage_status CHECK` 五状态;`checkin_by` 外键 |
| `sessions` | 登录会话 | `token PRIMARY KEY`;`user_id` 外键 |
| `audit_log` | 状态变更审计 | 记录操作人、动作、时间,可追溯 |

状态机(单向流转):

```
registered → checked_in → waiting → on_stage → done
 已登记       已签到       候场中      上台中      已完成
```

### 防重与一致性(核心,不靠前端禁用按钮)

1. **唯一约束**:`unique_code UNIQUE` 防止重复编号。
2. **条件 UPDATE**:签到用 `WHERE stage_status='registered'`,入队用 `WHERE stage_status='checked_in'`;并发下只有一个请求命中(`changes===0` 即冲突返回 409)。
3. **事务包裹**:签到、入队、呼叫、完成都在 `BEGIN IMMEDIATE` 事务中,失败自动回滚。
4. **单人在台索引**:`CREATE UNIQUE INDEX ... WHERE stage_status='on_stage'`,数据库层面保证同时最多一人在台上。
5. **审计日志**:每次状态变更写入 `audit_log`,可追溯操作人员与时间。

---

## 八、API 一览

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/login` | 公开 | 登录,返回 token |
| POST | `/api/register` | 公开 | 落地页自助领码(同邮箱幂等) |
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

统一错误格式:`{ "error": "CODE", "message": "...", "status": 4xx }`。

---

## 九、测试

```bash
cd event-checkin
npm run db:test        # 数据层 8 项
node src/api_test.js   # API 集成 19 项
```

- **数据层 8 项**:无效码、重复签到、未签到入队、重复入队、未完成就呼叫、重复编号、双人在台——全部正确拒绝。
- **API 层 19 项**:登录、错误密码、未登录拦截、角色越权、搜索筛选、领码幂等、签到、重复签到、入队、呼叫、完成、统计、大屏——全部通过。

---

## 十、评分标准对照

| 评估项 | 对应实现 |
|---|---|
| 功能完整性 25 | 5 页面 + 全部 API + 大屏实时同步 |
| 后端及业务逻辑 20 | 条件 UPDATE + 事务 + 全部校验在后端 |
| 数据库设计及一致性 15 | 唯一约束 + 部分索引 + 审计日志 |
| 前端及手机体验 10 | 手机适配 + 扫码兜底 + 明确错误提示 |
| 代码质量及架构 10 | 分层清晰、前后端分离、前端不决定业务状态 |
| 测试及异常处理 10 | 27 项自动化测试 + 统一错误处理 |
| GitHub 版本管理 5 | 本 README + 源码 + 数据库文件 |
| 技术讲解 5 | 三大主线:一个码串全场 / 校验在后端 / SSE 实时 |

---

## 十一、注意事项

- **Node 版本**:需 Node.js 22+,因使用内置实验性 `node:sqlite`(启动会有 ExperimentalWarning,属正常)。
- **扫码环境**:摄像头须在 `localhost` 或 HTTPS 下使用;不支持的浏览器用手动输入兜底。
- **端口占用**:若 3000/5173 被占用,分别设置 `PORT` 环境变量或 `npm run dev -- --port 5174`。
- **数据重置**:`cd event-checkin && npm run db:seed` 可恢复初始测试数据。
- **密码安全**:Demo 用 SHA-256,生产环境应改用 bcrypt / argon2。

---

## 十二、子项目文档

- 后端细节:[event-checkin/README.md](./event-checkin/README.md)
- 前端细节:[interview_front/README.md](./interview_front/README.md)
