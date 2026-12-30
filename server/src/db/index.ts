import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { SCHEMA_SQL } from './schema';

const dbDir = path.dirname(env.dbFile);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
if (!fs.existsSync(env.signatureDir)) fs.mkdirSync(env.signatureDir, { recursive: true });

export const db = new Database(env.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(SCHEMA_SQL);

/** 首次启动时保证有管理员账号，便于空库直接登录 */
export function ensureDefaultAdmin(): void {
  const row = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (row) return;
  db.prepare(
    `INSERT INTO users (username, password, role, name, phone)
     VALUES (?, ?, 'admin', ?, ?)`,
  ).run('admin', bcrypt.hashSync('admin123', 10), '系统管理员', '13800000000');
  console.log('[db] 已创建默认管理员：admin / admin123');
}

/** 记录任务操作日志 */
export function addTaskEvent(
  taskId: number,
  type: string,
  message: string,
  operatorId: number | null = null,
): void {
  db.prepare(
    'INSERT INTO task_events (task_id, type, message, operator_id) VALUES (?, ?, ?, ?)',
  ).run(taskId, type, message, operatorId);
}

export const nowText = (): string => {
  const d = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
