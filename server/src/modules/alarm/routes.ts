import { Router } from 'express';
import { db } from '../../db';
import { authenticate, currentUserId, requireRole } from '../../middleware/auth';
import type { AlarmRow } from '../../types';
import { HttpError, asyncHandler, ok, parseIntParam } from '../../utils/response';

const router = Router();
router.use(authenticate);

/** 报警列表 */
router.get(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const status = req.query.status ? String(req.query.status) : '';
    const page = parseIntParam(req.query.page, 1);
    const size = parseIntParam(req.query.size, 10);

    const where: string[] = [];
    const params: unknown[] = [];
    if (status) {
      where.push('a.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const total = (
      db.prepare(`SELECT COUNT(*) AS c FROM alarms a ${whereSql}`).get(...params) as { c: number }
    ).c;

    const list = db
      .prepare(
        `SELECT a.*, t.code, t.status AS task_status, b.plate_no, d.name AS driver_name
         FROM alarms a
         JOIN tasks t ON t.id = a.task_id
         JOIN buses b ON b.id = t.bus_id
         JOIN drivers d ON d.id = t.driver_id
         ${whereSql}
         ORDER BY a.id DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, size, (page - 1) * size);

    res.json(ok({ list, total, page, size }));
  }),
);

/** 报警处理 */
router.patch(
  '/:id/handle',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const alarm = db.prepare('SELECT * FROM alarms WHERE id = ?').get(req.params.id) as
      | AlarmRow
      | undefined;
    if (!alarm) throw new HttpError(404, '报警不存在');
    if (alarm.status === 'HANDLED') throw new HttpError(409, '该报警已处理');

    db.prepare(
      "UPDATE alarms SET status = 'HANDLED', handled_by = ?, handled_at = datetime('now','localtime') WHERE id = ?",
    ).run(currentUserId(req), alarm.id);

    const handled = db.prepare('SELECT * FROM alarms WHERE id = ?').get(alarm.id);
    res.json(ok(handled, '报警已处理'));
  }),
);

export default router;
