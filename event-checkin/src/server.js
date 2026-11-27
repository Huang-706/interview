// 毕业典礼系统 API 服务：Node 原生 http + node:sqlite，零第三方依赖
const http = require('node:http');
const crypto = require('node:crypto');
const { db, init } = require('./db');

// 顺序很重要：先建表、必要时填充数据，再加载会 prepare 语句的业务模块
init();
const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
if (userCount === 0) {
  const { seed } = require('./seed');
  seed();
  console.log('[db] seeded automatically');
}

const svc = require('./services/participants');
const { BusinessError } = svc;

const PORT = Number(process.env.PORT || 3000);
const ORIGIN = process.env.ORIGIN || '*';

// ---------- 认证 ----------
const hash = (password) => crypto.createHash('sha256').update(password).digest('hex');
const newToken = () => crypto.randomBytes(24).toString('hex');

function authenticate(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  const session = db.prepare(
    `SELECT s.*, u.username, u.role, u.display_name
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?`
  ).get(token, new Date().toISOString());
  return session || null;
}

function requireRole(user, ...roles) {
  if (!user) throw new BusinessError('UNAUTHORIZED', '请先登录', 401);
  if (roles.length && !roles.includes(user.role))
    throw new BusinessError('FORBIDDEN', `需要 ${roles.join(' 或 ')} 权限`, 403);
}

// ---------- SSE 实时推送 ----------
const clients = new Set();

function broadcast(type, payload) {
  const message = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try { res.write(message); } catch { clients.delete(res); }
  }
}

function pushState() {
  broadcast('state', { stats: svc.stats(), current: currentOnStage(), at: new Date().toISOString() });
}

function currentOnStage() {
  return db.prepare(
    `SELECT id, unique_code, name, called_at FROM participants WHERE stage_status = 'on_stage'`
  ).get() || null;
}

// ---------- 工具 ----------
function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) reject(new BusinessError('TOO_LARGE', '请求体过大', 413));
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new BusinessError('BAD_JSON', '请求体不是合法 JSON', 400)); }
    });
    req.on('error', reject);
  });
}

function pathOf(req) {
  return new URL(req.url, `http://localhost:${PORT}`).pathname;
}

// ---------- 路由 ----------
async function handle(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, {});

  const path = pathOf(req);
  const method = req.method;
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const user = authenticate(req);

  // 公开：登录
  if (path === '/api/login' && method === 'POST') {
    const { username, password } = await readBody(req);
    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username || '');
    if (!row || row.password_hash !== hash(password || ''))
      throw new BusinessError('BAD_CREDENTIALS', '用户名或密码错误', 401);
    const token = newToken();
    const expires = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
      .run(token, row.id, expires);
    return send(res, 200, {
      token,
      user: { id: row.id, username: row.username, role: row.role, display_name: row.display_name },
    });
  }

  // 公开：落地页领取二维码（学生自助登记）
  if (path === '/api/register' && method === 'POST') {
    const { name, email } = await readBody(req);
    if (!name || !name.trim()) throw new BusinessError('INVALID_NAME', '姓名不能为空', 400);
    if (!email || !/^\S+@\S+\.\S+$/.test(email))
      throw new BusinessError('INVALID_EMAIL', '邮箱格式不正确', 400);

    const generated = db.transaction(() => {
      const existing = db.prepare('SELECT unique_code FROM participants WHERE email = ?').get(email);
      if (existing) return existing.unique_code;
      const seq = db.prepare(
        `SELECT COUNT(*) AS n FROM participants WHERE unique_code LIKE 'GRAD-2026-%'`
      ).get().n + 1;
      const code = `GRAD-2026-${String(seq).padStart(3, '0')}`;
      db.prepare(
        'INSERT INTO participants (unique_code, name, email) VALUES (?, ?, ?)'
      ).run(code, name.trim(), email.trim());
      return code;
    })();
    broadcast('stats', { stats: svc.stats() });
    return send(res, 201, { uniqueCode: generated, name, email });
  }

  // 公开：舞台大屏初始状态
  if (path === '/api/display' && method === 'GET') {
    return send(res, 200, { current: currentOnStage(), stats: svc.stats() });
  }

  // 公开：SSE 实时流
  if (path === '/api/events' && method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': ORIGIN,
    });
    res.write(`event: state\ndata: ${JSON.stringify({
      stats: svc.stats(), current: currentOnStage(), at: new Date().toISOString(),
    })}\n\n`);
    clients.add(res);
    const timer = setInterval(() => res.write(': ping\n\n'), 15000);
    req.on('close', () => { clearInterval(timer); clients.delete(res); });
    return;
  }

  // 以下均需登录
  if (path === '/api/me' && method === 'GET') {
    requireRole(user);
    return send(res, 200, {
      user: { id: user.user_id, username: user.username, role: user.role, display_name: user.display_name },
    });
  }

  if (path === '/api/logout' && method === 'POST') {
    requireRole(user);
    const token = req.headers.authorization.slice(7);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return send(res, 200, { ok: true });
  }

  // 参与者列表（管理员）：搜索 + 状态筛选
  if (path === '/api/participants' && method === 'GET') {
    requireRole(user, 'admin');
    const search = url.searchParams.get('search') || '';
    const status = url.searchParams.get('status') || '';
    const rows = db.prepare(`
      SELECT p.*, u.display_name AS checkin_by_name
        FROM participants p LEFT JOIN users u ON u.id = p.checkin_by
       WHERE (? = '' OR p.name LIKE ? OR p.unique_code LIKE ? OR p.email LIKE ?)
         AND (? = '' OR p.stage_status = ?)
       ORDER BY p.id ASC
    `).all(search, `%${search}%`, `%${search}%`, `%${search}%`, status, status);
    return send(res, 200, { participants: rows });
  }

  // 新增参与者（管理员）
  if (path === '/api/participants' && method === 'POST') {
    requireRole(user, 'admin');
    const { name, email, uniqueCode } = await readBody(req);
    if (!name?.trim() || !email?.trim())
      throw new BusinessError('MISSING_FIELDS', '姓名和邮箱不能为空', 400);
    const code = uniqueCode?.trim() || `GRAD-2026-${Date.now().toString().slice(-8)}`;
    const result = db.prepare(
      'INSERT INTO participants (unique_code, name, email) VALUES (?, ?, ?)'
    ).run(code, name.trim(), email.trim());
    broadcast('stats', { stats: svc.stats() });
    return send(res, 201, { id: Number(result.lastInsertRowid), uniqueCode: code });
  }

  // 编辑参与者（管理员）
  const editMatch = path.match(/^\/api\/participants\/(\d+)$/);
  if (editMatch && method === 'PUT') {
    requireRole(user, 'admin');
    const id = Number(editMatch[1]);
    const { name, email, stageStatus } = await readBody(req);
    const current = db.prepare('SELECT * FROM participants WHERE id = ?').get(id);
    if (!current) throw new BusinessError('NOT_FOUND', '参与者不存在', 404);
    db.prepare(
      `UPDATE participants SET name = ?, email = ?, stage_status = ? WHERE id = ?`
    ).run(name?.trim() || current.name, email?.trim() || current.email,
      stageStatus || current.stage_status, id);
    pushState();
    return send(res, 200, { ok: true });
  }

  // 扫码查询参与者（签到员 / 舞台员）
  const lookupMatch = path.match(/^\/api\/lookup\/(.+)$/);
  if (lookupMatch && method === 'GET') {
    requireRole(user, 'entry', 'stage', 'admin');
    const p = svc.getByCode.get(decodeURIComponent(lookupMatch[1]));
    if (!p) throw new BusinessError('NOT_FOUND', '无效二维码或编号不存在', 404);
    return send(res, 200, { participant: p });
  }

  if (path === '/api/checkin' && method === 'POST') {
    requireRole(user, 'entry', 'admin');
    const { code, manual } = await readBody(req);
    const p = svc.checkIn(code, user.user_id);
    pushState();
    return send(res, 200, { participant: p, manual: Boolean(manual) });
  }

  if (path === '/api/stage/join' && method === 'POST') {
    requireRole(user, 'stage', 'admin');
    const { code } = await readBody(req);
    const p = svc.joinStage(code, user.user_id);
    pushState();
    return send(res, 200, { participant: p });
  }

  if (path === '/api/stage/call' && method === 'POST') {
    requireRole(user, 'stage', 'admin');
    const p = svc.callNext(user.user_id);
    pushState();
    return send(res, 200, { participant: p });
  }

  if (path === '/api/stage/complete' && method === 'POST') {
    requireRole(user, 'stage', 'admin');
    const { code } = await readBody(req);
    const p = svc.completeStage(code, user.user_id);
    pushState();
    return send(res, 200, { participant: p });
  }

  if (path === '/api/queue' && method === 'GET') {
    requireRole(user, 'stage', 'admin');
    const rows = db.prepare(`
      SELECT id, unique_code, name, joined_at FROM participants
       WHERE stage_status = 'waiting' ORDER BY joined_at ASC, id ASC
    `).all();
    return send(res, 200, { queue: rows });
  }

  if (path === '/api/stats' && method === 'GET') {
    requireRole(user);
    return send(res, 200, { stats: svc.stats() });
  }

  throw new BusinessError('NOT_FOUND', `接口不存在: ${method} ${path}`, 404);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (err instanceof BusinessError)
      return send(res, err.status, { error: err.code, message: err.message });
    console.error('[server] unexpected error:', err);
    return send(res, 500, { error: 'INTERNAL', message: '服务器内部错误' });
  });
});

server.listen(PORT, () => {
  console.log(`[api] http://localhost:${PORT}`);
  console.log(`[api] demo accounts: admin/admin123, entry/entry123, stage/stage123`);
});
