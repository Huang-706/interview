const crypto = require('crypto');
const { db, init } = require('./db');

// 面试 Demo 用 sha256 足够；生产环境请换 bcrypt/argon2
const hash = (password) => crypto.createHash('sha256').update(password).digest('hex');
const stamp = (offsetSeconds = 0) =>
  new Date(Date.now() + offsetSeconds * 1000).toISOString();

function seed() {
  init();

  db.transaction(() => {
    db.exec(`
      DELETE FROM audit_log;
      DELETE FROM sessions;
      DELETE FROM participants;
      DELETE FROM users;
      DELETE FROM sqlite_sequence WHERE name IN ('users', 'participants', 'audit_log');
    `);

    const addUser = db.prepare(
      'INSERT INTO users (username, password_hash, role, display_name) VALUES (?, ?, ?, ?)'
    );
    const admin = addUser.run('admin', hash('admin123'), 'admin', '系统管理员').lastInsertRowid;
    const entry = addUser.run('entry', hash('entry123'), 'entry', '签到工作人员').lastInsertRowid;
    const stage = addUser.run('stage', hash('stage123'), 'stage', '舞台工作人员').lastInsertRowid;

    const addParticipant = db.prepare(`
      INSERT INTO participants
        (unique_code, name, email, stage_status, checked_in_at, checkin_by, joined_at, called_at, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const surnames = ['张', '李', '王', '陈', '刘', '杨', '黄', '赵', '周', '吴'];
    const given = ['子涵', '雨桐', '浩然', '思远', '梓萱', '嘉怡', '一鸣', '欣妍', '博文', '若曦'];

    for (let i = 1; i <= 60; i++) {
      const code = `GRAD-2026-${String(i).padStart(3, '0')}`;
      const name = `${surnames[i % 10]}${given[(i * 3) % 10]}`;
      const email = `student${i}@grad.example.com`;

      let status = 'registered';
      let checkedInAt = null;
      let checkinBy = null;
      let joinedAt = null;
      let calledAt = null;
      let completedAt = null;

      if (i > 40 && i <= 50) {
        status = 'checked_in';
        checkedInAt = stamp(-3600 + i);
        checkinBy = entry;
      } else if (i > 50 && i <= 55) {
        status = 'waiting';
        checkedInAt = stamp(-3500 + i);
        checkinBy = entry;
        joinedAt = stamp(-1000 + i);
      } else if (i === 56) {
        status = 'on_stage';
        checkedInAt = stamp(-3400);
        checkinBy = entry;
        joinedAt = stamp(-900);
        calledAt = stamp(-30);
      } else if (i > 56) {
        status = 'done';
        checkedInAt = stamp(-3300 + i);
        checkinBy = entry;
        joinedAt = stamp(-800 + i);
        calledAt = stamp(-400 + i);
        completedAt = stamp(-200 + i);
      }

      addParticipant.run(code, name, email, status, checkedInAt, checkinBy,
        joinedAt, calledAt, completedAt);
    }
  })();

  const counts = db.prepare(
    `SELECT stage_status, COUNT(*) AS n FROM participants GROUP BY stage_status`
  ).all();
  console.log('[seed] 用户:', { admin: 'admin/admin123', entry: 'entry/entry123', stage: 'stage/stage123' });
  console.log('[seed] 参与者状态分布:', counts);
}

if (require.main === module) {
  seed();
}

module.exports = { seed };
