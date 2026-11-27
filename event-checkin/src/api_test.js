// 单进程集成测试：同一进程内启动服务并请求各接口，验证完整业务流程。
// 用法：node src/api_test.js
process.env.PORT = '3999';
process.env.DB_FILE = `itest_${Date.now()}.db`;

const http = require('node:http');

function req(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : '';
    const r = http.request({
      host: '127.0.0.1', port: 3999, path, method,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(raw || '{}') }); }
        catch { resolve({ status: res.statusCode, body: raw }); }
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

let passed = 0;
function check(label, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${label} ${extra}`); }
  else { console.log(`  ✗ ${label} ${extra}`); process.exitCode = 1; }
}

async function run() {
  require('./server'); // 启动服务（同一进程，自动建库+seed）
  await new Promise((r) => setTimeout(r, 300));

  console.log('\n[认证]');
  const login = await req('POST', '/api/login', { username: 'admin', password: 'admin123' });
  check('管理员登录', login.status === 200 && !!login.body.token, `status=${login.status}`);
  const admin = login.body.token;
  const entryLogin = await req('POST', '/api/login', { username: 'entry', password: 'entry123' });
  const entry = entryLogin.body.token;
  const stageLogin = await req('POST', '/api/login', { username: 'stage', password: 'stage123' });
  const stage = stageLogin.body.token;
  const bad = await req('POST', '/api/login', { username: 'admin', password: 'bad' });
  check('错误密码被拒', bad.status === 401 && bad.body.error === 'BAD_CREDENTIALS');
  const noauth = await req('GET', '/api/stats');
  check('未登录访问被拒', noauth.status === 401);

  console.log('\n[权限控制]');
  const entryList = await req('GET', '/api/participants', null, entry);
  check('签到员不能访问管理列表', entryList.status === 403);
  const adminList = await req('GET', '/api/participants?status=registered', null, admin);
  check('管理员可查看参与者', adminList.status === 200 && adminList.body.participants.length === 40,
    `count=${adminList.body.participants.length}`);
  const search = await req('GET', '/api/participants?search=GRAD-2026-001', null, admin);
  check('搜索可用', search.status === 200 && search.body.participants.length === 1);

  console.log('\n[领码落地页]');
  const reg = await req('POST', '/api/register', { name: '测试同学', email: 'api@test.com' });
  check('自助领码', reg.status === 201 && /^GRAD-2026-/.test(reg.body.uniqueCode || ''),
    reg.body.uniqueCode || '');
  const regAgain = await req('POST', '/api/register', { name: '测试同学', email: 'api@test.com' });
  check('同邮箱幂等返回同一码', regAgain.body.uniqueCode === reg.body.uniqueCode);
  const badEmail = await req('POST', '/api/register', { name: 'x', email: 'not-an-email' });
  check('非法邮箱被拒', badEmail.status === 400);

  console.log('\n[签到]');
  const newCode = reg.body.uniqueCode;
  const scan = await req('GET', `/api/lookup/${newCode}`, null, entry);
  check('扫码查询参与者', scan.status === 200 && scan.body.participant.name === '测试同学');
  const checkin = await req('POST', '/api/checkin', { code: newCode }, entry);
  check('签到成功并记录操作人员', checkin.status === 200 &&
    checkin.body.participant.stage_status === 'checked_in' &&
    checkin.body.participant.checkin_by != null);
  const dupCheckin = await req('POST', '/api/checkin', { code: newCode }, entry);
  check('重复签到被拒', dupCheckin.status === 409 && dupCheckin.body.error === 'ALREADY_CHECKED_IN');

  console.log('\n[舞台队列]');
  const join = await req('POST', '/api/stage/join', { code: newCode }, stage);
  check('加入队列成功', join.status === 200 && join.body.participant.stage_status === 'waiting');
  const dupJoin = await req('POST', '/api/stage/join', { code: newCode }, stage);
  check('重复入队被拒', dupJoin.status === 409);

  console.log('\n[舞台显示]');
  const display = await req('GET', '/api/display');
  check('大屏初始状态可读', display.status === 200 && display.body.current !== undefined);
  const finishCurrent = await req('POST', '/api/stage/complete',
    { code: display.body.current.unique_code }, stage);
  check('完成当前上台者', finishCurrent.status === 200);
  const call = await req('POST', '/api/stage/call', {}, stage);
  check('呼叫下一位', call.status === 200 && call.body.participant.stage_status === 'on_stage',
    call.body.participant?.unique_code || '');
  const callAgain = await req('POST', '/api/stage/call', {}, stage);
  check('台上有人时不能再呼叫', callAgain.status === 409);

  console.log('\n[统计]');
  const stats = await req('GET', '/api/stats', null, admin);
  check('统计数据完整', stats.status === 200 &&
    ['total', 'checkedIn', 'notCheckedIn', 'waiting', 'onStage', 'completed']
      .every((k) => typeof stats.body.stats[k] === 'number'));

  console.log(`\n集成测试完成：${passed} 项通过`);
  process.exit(process.exitCode || 0);
}

run().catch((e) => { console.error(e); process.exit(1); });
