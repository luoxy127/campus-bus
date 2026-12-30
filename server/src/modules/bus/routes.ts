import { Router } from 'express';
import QRCode from 'qrcode';
import { db } from '../../db';
import { authenticate, requireRole } from '../../middleware/auth';
import type { BusRow } from '../../types';
import {
  HttpError,
  asyncHandler,
  ok,
  parseIntParam,
  requireString,
} from '../../utils/response';

const router = Router();
router.use(authenticate);

/** 校车二维码内容约定：campusbus://bus/<bus_code> */
export const qrContent = (busCode: string): string => `campusbus://bus/${busCode}`;

/** 从扫码结果里提取车辆编码（兼容直接扫编码文本） */
export const normalizeBusCode = (input: string): string => {
  const text = input.trim();
  const idx = text.lastIndexOf('/');
  return idx >= 0 ? text.slice(idx + 1).trim() : text;
};

/** 列表（管理端） */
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
      where.push('(plate_no LIKE ? OR model LIKE ? OR bus_code LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const total = (
      db.prepare(`SELECT COUNT(*) AS c FROM buses ${whereSql}`).get(...params) as { c: number }
    ).c;
    const list = db
      .prepare(`SELECT * FROM buses ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...params, size, (page - 1) * size) as BusRow[];

    res.json(ok({ list, total, page, size }));
  }),
);

/** 下拉选项（司机端认定时也需要知道车辆信息，故两种角色都可读） */
router.get(
  '/options',
  asyncHandler(async (_req, res) => {
    const list = db
      .prepare('SELECT id, plate_no, model, capacity, bus_code, status FROM buses ORDER BY plate_no')
      .all();
    res.json(ok(list));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const bus = db.prepare('SELECT * FROM buses WHERE id = ?').get(req.params.id) as
      | BusRow
      | undefined;
    if (!bus) throw new HttpError(404, '校车不存在');
    res.json(ok(bus));
  }),
);

/** 校车二维码（返回 dataURL，管理端可直接展示/打印） */
router.get(
  '/:id/qrcode',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const bus = db.prepare('SELECT * FROM buses WHERE id = ?').get(req.params.id) as
      | BusRow
      | undefined;
    if (!bus) throw new HttpError(404, '校车不存在');

    const content = qrContent(bus.bus_code);
    const dataUrl = await QRCode.toDataURL(content, { width: 320, margin: 1 });
    res.json(ok({ busCode: bus.bus_code, plateNo: bus.plate_no, content, dataUrl }));
  }),
);

router.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const plateNo = requireString(req.body?.plateNo, '车牌号');
    const model = String(req.body?.model ?? '').trim();
    const capacity = parseIntParam(req.body?.capacity, 40);
    const remark = String(req.body?.remark ?? '').trim();
    const status = ['idle', 'busy', 'maintenance'].includes(req.body?.status)
      ? String(req.body.status)
      : 'idle';

    const exists = db.prepare('SELECT id FROM buses WHERE plate_no = ?').get(plateNo);
    if (exists) throw new HttpError(409, '车牌号已存在');

    const busCode = `BUS-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
    const info = db
      .prepare(
        'INSERT INTO buses (plate_no, model, capacity, bus_code, status, remark) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(plateNo, model || null, capacity, busCode, status, remark || null);

    const created = db.prepare('SELECT * FROM buses WHERE id = ?').get(info.lastInsertRowid);
    res.json(ok(created, '校车创建成功'));
  }),
);

router.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const bus = db.prepare('SELECT * FROM buses WHERE id = ?').get(req.params.id) as
      | BusRow
      | undefined;
    if (!bus) throw new HttpError(404, '校车不存在');

    const plateNo = String(req.body?.plateNo ?? bus.plate_no).trim();
    const model = String(req.body?.model ?? bus.model ?? '').trim();
    const capacity = parseIntParam(req.body?.capacity, bus.capacity);
    const remark = String(req.body?.remark ?? bus.remark ?? '').trim();
    const status = ['idle', 'busy', 'maintenance'].includes(req.body?.status)
      ? String(req.body.status)
      : bus.status;

    const dup = db
      .prepare('SELECT id FROM buses WHERE plate_no = ? AND id <> ?')
      .get(plateNo, bus.id);
    if (dup) throw new HttpError(409, '车牌号已被其他校车占用');

    db.prepare(
      'UPDATE buses SET plate_no = ?, model = ?, capacity = ?, status = ?, remark = ? WHERE id = ?',
    ).run(plateNo, model || null, capacity, status, remark || null, bus.id);

    res.json(ok(db.prepare('SELECT * FROM buses WHERE id = ?').get(bus.id), '校车信息已更新'));
  }),
);

router.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const used = db
      .prepare("SELECT COUNT(*) AS c FROM tasks WHERE bus_id = ? AND status IN ('ASSIGNED','CONFIRMED','RUNNING')")
      .get(id) as { c: number };
    if (used.c > 0) throw new HttpError(409, '该车辆存在未结束的任务，无法删除');
    db.prepare('DELETE FROM buses WHERE id = ?').run(id);
    res.json(ok(null, '校车已删除'));
  }),
);

export default router;
