const assert = require('node:assert/strict');
const { db } = require('../db');
const { seed } = require('../seed');
const svc = require('./participants');

function expectError(fn, code) {
  assert.throws(fn, (err) => {
    assert.equal(err.code, code, `期望 ${code}，实际 ${err.code}: ${err.message}`);
    return true;
  });
}

function run() {
  seed();
  console.log('\n== 初始统计 ==', svc.stats());

  // 1. 无效二维码
  expectError(() => svc.checkIn('NO-SUCH-CODE', 2), 'NOT_FOUND');
  console.log('✓ 无效二维码被拒绝');

  // 2. 重复签到：GRAD-2026-041 在 seed 中已是 checked_in
  expectError(() => svc.checkIn('GRAD-2026-041', 2), 'ALREADY_CHECKED_IN');
  console.log('✓ 重复签到被拒绝（并发兜底）');

  // 3. 未签到不能入队
  expectError(() => svc.joinStage('GRAD-2026-001', 3), 'INVALID_STAGE_STATE');
  console.log('✓ 未签到不能加入舞台队列');

  // 4. 正常流转：登记 -> 签到 -> 入队
  const checked = svc.checkIn('GRAD-2026-001', 2);
  assert.equal(checked.stage_status, 'checked_in');
  assert.ok(checked.checked_in_at);
  assert.equal(checked.checkin_by, 2);
  assert.throws(() => svc.checkIn('GRAD-2026-001', 2), { code: 'ALREADY_CHECKED_IN' });

  const queued = svc.joinStage('GRAD-2026-001', 3);
  assert.equal(queued.stage_status, 'waiting');
  expectError(() => svc.joinStage('GRAD-2026-001', 3), 'INVALID_STAGE_STATE');
  console.log('✓ 签到 -> 入队正常，重复入队被拒绝');

  // 5. 台上已有人时不能呼叫下一位（seed 中 GRAD-2026-056 在台上）
  expectError(() => svc.callNext(3), 'CURRENT_NOT_FINISHED');
  console.log('✓ 上一位未完成时不能呼叫下一位');

  // 6. 完成当前上台者后，按加入时间呼叫下一位
  const done = svc.completeStage('GRAD-2026-056', 3);
  assert.equal(done.stage_status, 'done');
  const called = svc.callNext(3);
  assert.equal(called.stage_status, 'on_stage');
  assert.equal(called.unique_code, 'GRAD-2026-051'); // 最早入队的人
  console.log('✓ 完成 -> 呼叫下一位，按入队时间排序');

  // 7. 数据库唯一约束兜底：手工插入重复编号必然失败
  assert.throws(() => db.prepare(
    `INSERT INTO participants (unique_code, name, email) VALUES (?, ?, ?)`
  ).run('GRAD-2026-001', '重复', 'dup@example.com'), /UNIQUE constraint failed/);
  console.log('✓ unique_code 唯一约束生效');

  // 8. 单人在台唯一索引兜底
  db.prepare(`UPDATE participants SET stage_status='waiting' WHERE unique_code='GRAD-2026-051'`).run();
  db.prepare(`UPDATE participants SET stage_status='on_stage' WHERE unique_code='GRAD-2026-052'`).run();
  assert.throws(() => db.prepare(
    `UPDATE participants SET stage_status='on_stage' WHERE unique_code='GRAD-2026-053'`
  ).run(), /UNIQUE constraint failed/);
  console.log('✓ 数据库层面保证同时只有一人在台上');

  console.log('\n== 最终统计 ==', svc.stats());
  console.log('\n全部测试通过 ✓');
  seed(); // 恢复干净的演示数据
}

run();
