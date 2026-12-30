import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../../db';
import { authenticate, requireRole } from '../../middleware/auth';
import type { DriverRow, UserRow } from '../../types';
import {
  HttpError,
  asyncHandler,
  ok,
  parseIntParam,
  requireString,
} from '../../utils/response';

const router = Router();
router.use(authenticate);

/** 司机列表 */
router.get(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const keyword = String(req.query.keyword ?? '').trim();
    const page = parseIntParam(req.query.page, 1);
    const size = parseIntParam(req.query.size, 10);

    const where: string[] = [];
    const params: unknown[] = [];
    if (keyword) {
      where.push('(d.name LIKE ? OR d.phone LIKE ? OR d.license_no LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const total = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM drivers d ${whereSql}`)
        .get(...params) as { c: number }
    ).c;

    const list = db
      .prepare(
        `SELECT d.*, u.username AS account, u.id AS user_id
         FROM drivers d LEFT JOIN users u ON u.driver_id = d.id
         ${whereSql} ORDER BY d.id DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, size, (page - 1) * size);

    res.json(ok({ list, total, page, size }));
  }),
);

/** 司机下拉选项（任务派发用） */
router.get(
  '/options',
  asyncHandler(async (_req, res) => {
    const list = db
      .prepare('SELECT id, name, phone, status FROM drivers ORDER BY id')
      .all();
    res.json(ok(list));
  }),
);

router.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const name = requireString(req.body?.name, '司机姓名');
    const phone = requireString(req.body?.phone, '手机号');
    const licenseNo = String(req.body?.license_no ?? '').trim();
    const remark = String(req.body?.remark ?? '').trim();
    const username = String(req.body?.username ?? phone).trim();
    const password = String(req.body?.password ?? '123456');

    const dup = db.prepare('SELECT id FROM drivers WHERE phone = ?').get(phone);
    if (dup) throw new HttpError(409, '该手机号已登记为司机');

    const accountDup = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (accountDup) throw new HttpError(409, `登录账号 ${username} 已存在，请换一个用户名`);

    const info = db
      .prepare(
        "INSERT INTO drivers (name, phone, license_no, status, remark) VALUES (?, ?, ?, 'available', ?)",
      )
      .run(name, phone, licenseNo || null, remark || null);

    const driverId = Number(info.lastInsertRowid);
    db.prepare(
      "INSERT INTO users (username, password, role, name, phone, driver_id) VALUES (?, ?, 'driver', ?, ?, ?)",
    ).run(username, bcrypt.hashSync(password, 10), name, phone, driverId);

    const created = db.prepare('SELECT * FROM drivers WHERE id = ?').get(driverId) as DriverRow;
    res.json(ok({ ...created, account: username, initialPassword: password }, '司机创建成功'));
  }),
);

router.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(req.params.id) as
      | DriverRow
      | undefined;
    if (!driver) throw new HttpError(404, '司机不存在');

    const name = String(req.body?.name ?? driver.name).trim();
    const phone = String(req.body?.phone ?? driver.phone).trim();
    const licenseNo = String(req.body?.license_no ?? driver.license_no ?? '').trim();
    const remark = String(req.body?.remark ?? driver.remark ?? '').trim();
    const status = ['available', 'busy', 'off'].includes(req.body?.status)
      ? String(req.body.status)
      : driver.status;

    const dup = db
      .prepare('SELECT id FROM drivers WHERE phone = ? AND id <> ?')
      .get(phone, driver.id);
    if (dup) throw new HttpError(409, '手机号已被其他司机占用');

    db.prepare(
      'UPDATE drivers SET name = ?, phone = ?, license_no = ?, status = ?, remark = ? WHERE id = ?',
    ).run(name, phone, licenseNo || null, status, remark || null, driver.id);

    // 同步账号上的姓名/手机
    db.prepare('UPDATE users SET name = ?, phone = ? WHERE driver_id = ?').run(
      name,
      phone,
      driver.id,
    );

    res.json(ok(db.prepare('SELECT * FROM drivers WHERE id = ?').get(driver.id), '司机信息已更新'));
  }),
);

/** 重置司机登录密码 */
router.post(
  '/:id/reset-password',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const driverId = Number(req.params.id);
    const user = db.prepare('SELECT * FROM users WHERE driver_id = ?').get(driverId) as
      | UserRow
      | undefined;
    if (!user) throw new HttpError(404, '该司机还没有登录账号');

    const password = String(req.body?.password ?? '123456');
    db.prepare('UPDATE users SET password = ? WHERE id = ?').run(
      bcrypt.hashSync(password, 10),
      user.id,
    );
    res.json(ok({ username: user.username, password }, '密码已重置'));
  }),
);

router.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const used = db
      .prepare("SELECT COUNT(*) AS c FROM tasks WHERE driver_id = ? AND status IN ('ASSIGNED','CONFIRMED','RUNNING')")
      .get(id) as { c: number };
    if (used.c > 0) throw new HttpError(409, '该司机存在未结束的任务，无法删除');

    db.prepare('DELETE FROM users WHERE driver_id = ?').run(id);
    db.prepare('DELETE FROM drivers WHERE id = ?').run(id);
    res.json(ok(null, '司机及其登录账号已删除'));
  }),
);

export default router;
