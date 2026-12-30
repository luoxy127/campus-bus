import { Router } from 'express';
import { db } from '../../db';
import { authenticate, requireRole } from '../../middleware/auth';
import type { LngLat, RouteRow } from '../../types';
import { distanceToPolyline, parsePoints, polylineLength } from '../../utils/geo';
import {
  HttpError,
  asyncHandler,
  ok,
  parseIntParam,
  requireString,
} from '../../utils/response';

const router = Router();
router.use(authenticate);

const mapRoute = (row: RouteRow) => ({ ...row, points: parsePoints(row.points) });

const validatePoints = (input: unknown): LngLat[] => {
  if (!Array.isArray(input) || input.length < 2) {
    throw new HttpError(400, '路线至少需要 2 个坐标点');
  }
  const points = input
    .filter(
      (item): item is number[] =>
        Array.isArray(item) &&
        item.length >= 2 &&
        Number.isFinite(Number(item[0])) &&
        Number.isFinite(Number(item[1])),
    )
    .map((item) => [Number(item[0]), Number(item[1])] as LngLat);
  if (points.length < 2) throw new HttpError(400, '路线坐标格式不正确');
  return points;
};

/** 路线列表（管理端可搜索；司机端用于任务详情地图，因此不限制角色） */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const keyword = String(req.query.keyword ?? '').trim();
    const page = parseIntParam(req.query.page, 1);
    const size = parseIntParam(req.query.size, 50);

    const where: string[] = [];
    const params: unknown[] = [];
    if (keyword) {
      where.push('(name LIKE ? OR start_name LIKE ? OR end_name LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const total = (
      db.prepare(`SELECT COUNT(*) AS c FROM routes ${whereSql}`).get(...params) as { c: number }
    ).c;
    const list = db
      .prepare(`SELECT * FROM routes ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...params, size, (page - 1) * size) as RouteRow[];

    res.json(ok({ list: list.map(mapRoute), total, page, size }));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const row = db.prepare('SELECT * FROM routes WHERE id = ?').get(req.params.id) as
      | RouteRow
      | undefined;
    if (!row) throw new HttpError(404, '路线不存在');
    res.json(ok(mapRoute(row)));
  }),
);

router.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const name = requireString(req.body?.name, '路线名称');
    const startName = requireString(req.body?.startName, '起点名称');
    const endName = requireString(req.body?.endName, '终点名称');
    const points = validatePoints(req.body?.points);
    const remark = String(req.body?.remark ?? '').trim();

    const dup = db.prepare('SELECT id FROM routes WHERE name = ?').get(name);
    if (dup) throw new HttpError(409, '路线名称已存在');

    const distanceM = parseIntParam(req.body?.distanceM, polylineLength(points));
    const durationMin = parseIntParam(req.body?.durationMin, Math.max(5, Math.round(distanceM / 400)));

    const info = db
      .prepare(
        'INSERT INTO routes (name, start_name, end_name, distance_m, duration_min, points, remark) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(name, startName, endName, distanceM, durationMin, JSON.stringify(points), remark || null);

    const created = db.prepare('SELECT * FROM routes WHERE id = ?').get(info.lastInsertRowid) as RouteRow;
    res.json(ok(mapRoute(created), '路线创建成功'));
  }),
);

router.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const row = db.prepare('SELECT * FROM routes WHERE id = ?').get(req.params.id) as
      | RouteRow
      | undefined;
    if (!row) throw new HttpError(404, '路线不存在');

    const name = String(req.body?.name ?? row.name).trim();
    const dup = db.prepare('SELECT id FROM routes WHERE name = ? AND id <> ?').get(name, row.id);
    if (dup) throw new HttpError(409, '路线名称已被占用');

    const startName = String(req.body?.startName ?? row.start_name).trim();
    const endName = String(req.body?.endName ?? row.end_name).trim();
    const points = req.body?.points ? validatePoints(req.body.points) : parsePoints(row.points);
    const remark = String(req.body?.remark ?? row.remark ?? '').trim();

    const distanceM = points
      ? parseIntParam(req.body?.distanceM, polylineLength(points))
      : row.distance_m;
    const durationMin = parseIntParam(req.body?.durationMin, row.duration_min);

    db.prepare(
      'UPDATE routes SET name = ?, start_name = ?, end_name = ?, distance_m = ?, duration_min = ?, points = ?, remark = ? WHERE id = ?',
    ).run(
      name,
      startName,
      endName,
      distanceM,
      durationMin,
      JSON.stringify(points),
      remark || null,
      row.id,
    );

    const updated = db.prepare('SELECT * FROM routes WHERE id = ?').get(row.id) as RouteRow;
    res.json(ok(mapRoute(updated), '路线已更新'));
  }),
);

router.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const used = db
      .prepare("SELECT COUNT(*) AS c FROM tasks WHERE route_id = ? AND status IN ('ASSIGNED','CONFIRMED','RUNNING')")
      .get(id) as { c: number };
    if (used.c > 0) throw new HttpError(409, '该路线存在未结束的任务，无法删除');
    db.prepare('DELETE FROM routes WHERE id = ?').run(id);
    res.json(ok(null, '路线已删除'));
  }),
);

/** 计算某个坐标到指定路线的距离（管理端/调试用） */
router.post(
  '/:id/distance',
  asyncHandler(async (req, res) => {
    const row = db.prepare('SELECT * FROM routes WHERE id = ?').get(req.params.id) as
      | RouteRow
      | undefined;
    if (!row) throw new HttpError(404, '路线不存在');
    const lng = Number(req.body?.lng);
    const lat = Number(req.body?.lat);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      throw new HttpError(400, '坐标格式不正确');
    }
    const distance = distanceToPolyline([lng, lat], parsePoints(row.points));
    res.json(ok({ distance: Math.round(distance) }));
  }),
);

export default router;
