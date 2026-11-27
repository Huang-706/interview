-- 毕业典礼 QR Code 签到及舞台管理系统 · 数据库结构
-- 设计目标：用数据库约束兜底并发防重，业务逻辑不依赖前端禁用按钮

PRAGMA foreign_keys = ON;

-- 工作人员 / 管理员账号，三种角色
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'entry', 'stage')),
  display_name  TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 参与者：unique_code 是二维码内容，也是业务唯一标识
CREATE TABLE IF NOT EXISTS participants (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  unique_code   TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  stage_status  TEXT NOT NULL DEFAULT 'registered'
                CHECK (stage_status IN ('registered', 'checked_in', 'waiting', 'on_stage', 'done')),
  checked_in_at TEXT,
  checkin_by    INTEGER REFERENCES users(id),
  joined_at     TEXT,
  called_at     TEXT,
  completed_at  TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 登录会话，token 由后端随机生成
CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 状态变更审计日志：记录谁在什么时候做了什么，便于排查重复操作
CREATE TABLE IF NOT EXISTS audit_log (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id INTEGER REFERENCES participants(id),
  actor_id       INTEGER REFERENCES users(id),
  action         TEXT NOT NULL,
  detail         TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 按状态筛选、按入队时间排队都要走索引
CREATE INDEX IF NOT EXISTS idx_participants_status ON participants(stage_status);
CREATE INDEX IF NOT EXISTS idx_participants_queue  ON participants(stage_status, joined_at);
CREATE INDEX IF NOT EXISTS idx_audit_participant   ON audit_log(participant_id);

-- 数据库层面保证「同一时间最多一个人在台上」
-- 若有人试图把第二个人改成 on_stage，SQLite 直接抛 UNIQUE 约束错误
CREATE UNIQUE INDEX IF NOT EXISTS idx_single_on_stage
  ON participants((1)) WHERE stage_status = 'on_stage';
