// 使用 Node.js 22 内置 node:sqlite，零第三方依赖，面试现场最稳。
// 若换成 better-sqlite3，只需把 DatabaseSync 换成 Database 并保留下面的 transaction 兼容层。
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = process.env.DB_FILE || 'grad2026.db';
const DB_PATH = path.join(DATA_DIR, DB_FILE);

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);

// 用默认 rollback journal 模式：node:sqlite 在部分 Windows 文件系统上
// 对 WAL 的 -shm 文件处理有 readonly 问题，单机 Demo 无需 WAL。
db.exec('PRAGMA journal_mode = DELETE');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

// node:sqlite 没有 db.transaction()，补一个同款 API，业务代码无需改动
db.transaction = (fn) => (...args) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(...args);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
};

function init() {
  const schema = fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8');
  db.exec(schema);
  console.log(`[db] schema applied -> ${DB_PATH}`);
}

if (require.main === module) {
  init();
}

module.exports = { db, init, DB_PATH };
