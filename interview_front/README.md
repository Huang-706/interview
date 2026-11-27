# 毕业典礼 QR Code 签到及舞台管理系统 · 前端

Vue 3 + Vite，五个页面覆盖学生、管理员、签到员、舞台员与大屏。

## 运行

先启动后端（见 `../event-checkin/README.md`，默认 3000 端口），再启动前端：

```bash
npm install
npm run dev        # http://localhost:5173
```

Vite 已配置 `/api` 代理到 `http://localhost:3000`，前后端分离但同源访问。
`npm run build` 可构建生产版本。

二维码生成库 `qrcode` 与其依赖 `dijkstrajs` 已放入本地 `node_modules/`（该环境 npm 网络不可用）。在有网络的机器上可直接 `npm install qrcode` 替代。源码用标准 `import QRCode from 'qrcode'`，由 Vite 自动完成 CommonJS→ESM 转换。

## 页面

| 路由 | 页面 | 使用者 | 功能 |
|---|---|---|---|
| `/` | 领取二维码 | 学生 | 填姓名邮箱生成专属 QR，可保存到手机，同邮箱幂等 |
| `/admin` | 管理后台 | 管理员 | 登录、Dashboard 六项统计、搜索筛选、新增/编辑参与者 |
| `/entry` | 签到台 | 签到员 | 登录、摄像头扫码/手动输入、核对资料、确认签到、防重复 |
| `/stage` | 舞台管理 | 舞台员 | 扫码入队、按时间排队、呼叫下一位、确认完成 |
| `/display` | 舞台大屏 | 投影/全屏 | 显示当前上台者姓名编号，SSE 自动刷新，显示连接状态 |

## 扫码说明

- 使用浏览器原生 `BarcodeDetector` API 调摄像头扫码（Android Chrome / Edge 支持）。
- iOS Safari 等不支持的浏览器会提示改用**手动输入编号**（需求本身要求该兜底能力）。
- 扫码必须在 `localhost` 或 HTTPS 下使用，否则浏览器禁止访问摄像头。

## 演示账号

admin/admin123（管理员）· entry/entry123（签到）· stage/stage123（舞台）

## 关键设计

- `src/api.js`：统一请求层，自动带 token，401 时清理会话，错误提示统一。
- `src/composables/useScanner.js`：摄像头扫码封装，同一码 3 秒内不重复触发。
- 所有状态变更都提交后端校验，前端不自行决定业务状态。
- `/display` 用 EventSource 订阅 `/api/events`，舞台切换后大屏自动更新，无需刷新。
