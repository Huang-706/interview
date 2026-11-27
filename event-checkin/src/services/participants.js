const { db } = require('../db');

// 带 HTTP 状态码的业务错误，API 层直接映射为 4xx
class BusinessError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const now = () => new Date().toISOString();

const getByCode = db.prepare('SELECT * FROM participants WHERE unique_code = ?');
const getById = db.prepare('SELECT * FROM participants WHERE id = ?');
const log = db.prepare(
  'INSERT INTO audit_log (participant_id, actor_id, action, detail) VALUES (?, ?, ?, ?)'
);

function requireParticipant(code) {
  const p = getByCode.get(code);
  if (!p) throw new BusinessError('NOT_FOUND', '二维码无效或参与者不存在', 404);
  return p;
}

/**
 * 签到：条件 UPDATE 是原子的，两个工作人员同时扫同一码，
 * 只有一个会命中 registered，另一个 changes=0 后走冲突分支。
 */
const checkIn = db.transaction((code, actorId) => {
  const before = requireParticipant(code);
  const result = db.prepare(`
    UPDATE participants
       SET stage_status = 'checked_in', checked_in_at = ?, checkin_by = ?
     WHERE unique_code = ? AND stage_status = 'registered'
  `).run(now(), actorId, code);

  if (result.changes === 0) {
    const current = getByCode.get(code);
    throw current
      ? new BusinessError('ALREADY_CHECKED_IN', `该参与者已签到（当前状态：${current.stage_status}）`, 409)
      : new BusinessError('NOT_FOUND', '参与者不存在', 404);
  }

  log.run(before.id, actorId, 'check_in', code);
  return getByCode.get(code);
});

/** 加入舞台队列：只有已签到的人才能入队，且不能重复入队 */
const joinStage = db.transaction((code, actorId) => {
  requireParticipant(code);
  const result = db.prepare(`
    UPDATE participants
       SET stage_status = 'waiting', joined_at = ?
     WHERE unique_code = ? AND stage_status = 'checked_in'
  `).run(now(), code);

  if (result.changes === 0) {
    const current = getByCode.get(code);
    throw new BusinessError('INVALID_STAGE_STATE',
      current.stage_status === 'waiting'
        ? '该参与者已在等候队列中'
        : '只有已签到的参与者才能加入舞台队列', 409);
  }

  const p = getByCode.get(code);
  log.run(p.id, actorId, 'join_stage', code);
  return p;
});

/** 呼叫下一位：按加入时间排序，且上一位必须已完成 */
const callNext = db.transaction((actorId) => {
  const onStage = db.prepare(
    `SELECT id, name FROM participants WHERE stage_status = 'on_stage'`
  ).get();
  if (onStage) {
    throw new BusinessError('CURRENT_NOT_FINISHED',
      `${onStage.name} 仍在台上，请先确认完成`, 409);
  }

  const next = db.prepare(`
    SELECT * FROM participants
     WHERE stage_status = 'waiting'
     ORDER BY joined_at ASC, id ASC
     LIMIT 1
  `).get();
  if (!next) throw new BusinessError('QUEUE_EMPTY', '等候队列为空', 404);

  db.prepare(`
    UPDATE participants SET stage_status = 'on_stage', called_at = ? WHERE id = ?
  `).run(now(), next.id);

  log.run(next.id, actorId, 'call_next', next.unique_code);
  return getById.get(next.id);
});

/** 确认完成：只有 on_stage 状态的人能被标记完成 */
const completeStage = db.transaction((code, actorId) => {
  const before = requireParticipant(code);
  const result = db.prepare(`
    UPDATE participants
       SET stage_status = 'done', completed_at = ?
     WHERE unique_code = ? AND stage_status = 'on_stage'
  `).run(now(), code);

  if (result.changes === 0) {
    throw new BusinessError('NOT_ON_STAGE',
      `该参与者当前状态为 ${before.stage_status}，不在台上`, 409);
  }

  log.run(before.id, actorId, 'complete_stage', code);
  return getByCode.get(code);
});

/** Dashboard 统计，一次查询出全部计数 */
function stats() {
  const rows = db.prepare(`
    SELECT stage_status, COUNT(*) AS n FROM participants GROUP BY stage_status
  `).all();
  const map = Object.fromEntries(rows.map((r) => [r.stage_status, r.n]));
  return {
    total: Object.values(map).reduce((a, b) => a + b, 0),
    checkedIn: map.checked_in + map.waiting + map.on_stage + map.done || 0,
    notCheckedIn: map.registered || 0,
    waiting: map.waiting || 0,
    onStage: map.on_stage || 0,
    completed: map.done || 0,
  };
}

module.exports = { BusinessError, checkIn, joinStage, callNext, completeStage, stats, getByCode };
