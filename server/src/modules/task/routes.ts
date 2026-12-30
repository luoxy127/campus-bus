import { Router } from 'express';
import { db } from '../../db';
import {
  authenticate,
  currentDriverId,
  currentUserId,
  requireRole,
} from '../../middleware/auth';
import {
  HttpError,
  asyncHandler,
  ok,
  parseIntParam,
  requireString,
} from '../../utils/response';
import {
  cancelTask,
  confirmTask,
  createTask,
  getTaskDetail,
  getTaskLive,
  listTasks,
  reportTrack,
  startTask,
  submitSignature,
  updateTask,
} from './task.service';

const router = Router();
router.use(authenticate);

/** 任务列表：管理员看全部，司机只能看自己的 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new HttpError(401, '未登录');
    const isDriver = req.user.role === 'driver';
    const driverId = isDriver ? currentDriverId(req) : Number(req.query.driverId) || undefined;

    const result = listTasks({
      status: req.query.status ? String(req.query.status) : undefined,
      driverId,
      busId: Number(req.query.busId) || undefined,
      routeId: Number(req.query.routeId) || undefined,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
      keyword: req.query.keyword ? String(req.query.keyword).trim() : undefined,
      page: parseIntParam(req.query.page, 1),
      size: parseIntParam(req.query.size, 10),
    });

    res.json(ok(result));
  }),
);

/** 司机首页 / AI 用：我的任务（默认取全部，按开始时间倒序） */
router.get(
  '/my',
  requireRole('driver'),
  asyncHandler(async (req, res) => {
    const driverId = currentDriverId(req);
    const result = listTasks({
      status: req.query.status ? String(req.query.status) : undefined,
      driverId,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
      keyword: req.query.keyword ? String(req.query.keyword).trim() : undefined,
      page: 1,
      size: parseIntParam(req.query.size, 50),
    });
    res.json(ok(result));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const detail = getTaskDetail(req.params.id);
    if (req.user?.role === 'driver' && detail.driver_id !== req.user.driverId) {
      throw new HttpError(403, '无权查看他人的任务');
    }
    res.json(ok(detail));
  }),
);

/** 司机端轮询任务实时状态（含报警） */
router.get(
  '/:id/live',
  requireRole('driver'),
  asyncHandler(async (req, res) => {
    res.json(ok(getTaskLive(Number(req.params.id), currentDriverId(req))));
  }),
);

/** 管理员创建接送任务：校车 + 司机 + 路线 + 起止时间 */
router.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const busId = Number(req.body?.busId);
    const driverId = Number(req.body?.driverId);
    const routeId = Number(req.body?.routeId);
    if (!busId || !driverId || !routeId) throw new HttpError(400, '校车、司机、路线均为必填');
    const startTime = requireString(req.body?.startTime, '开始时间');
    const endTime = requireString(req.body?.endTime, '结束时间');

    const task = createTask({
      busId,
      driverId,
      routeId,
      startTime,
      endTime,
      remark: req.body?.remark,
      createdBy: currentUserId(req),
    });
    res.json(ok(task, '任务创建成功'));
  }),
);

router.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const task = updateTask(Number(req.params.id), req.body ?? {}, currentUserId(req));
    res.json(ok(task, '任务已更新'));
  }),
);

router.post(
  '/:id/cancel',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    res.json(ok(cancelTask(Number(req.params.id), currentUserId(req)), '任务已取消'));
  }),
);

/** 司机扫码认定任务 */
router.post(
  '/:id/confirm',
  requireRole('driver'),
  asyncHandler(async (req, res) => {
    const rawCode = requireString(req.body?.busCode, '二维码内容');
    const task = confirmTask(Number(req.params.id), currentDriverId(req), rawCode, currentUserId(req));
    res.json(ok(task, '扫码认定成功'));
  }),
);

/** 司机开始任务（开始路线跟踪） */
router.post(
  '/:id/start',
  requireRole('driver'),
  asyncHandler(async (req, res) => {
    const task = startTask(Number(req.params.id), currentDriverId(req), currentUserId(req));
    res.json(ok(task, '任务已开始'));
  }),
);

/** 司机上报轨迹点（支持批量） */
router.post(
  '/:id/track',
  requireRole('driver'),
  asyncHandler(async (req, res) => {
    const points = req.body?.points ?? (req.body?.lng !== undefined ? [req.body] : []);
    const result = reportTrack(Number(req.params.id), currentDriverId(req), points);
    res.json(ok(result, result.message));
  }),
);

/** 司机提交手写签名，任务结束 */
router.post(
  '/:id/signature',
  requireRole('driver'),
  asyncHandler(async (req, res) => {
    const image = requireString(req.body?.image, '签名图片');
    const result = submitSignature(Number(req.params.id), currentDriverId(req), image, currentUserId(req));
    res.json(ok({ task: result.task, signatureUrl: `/uploads/signatures/${result.signatureFile}` }, '任务已完成'));
  }),
);

/** 历史轨迹（管理员回放用） */
router.get(
  '/:id/track',
  asyncHandler(async (req, res) => {
    const detail = getTaskDetail(req.params.id);
    if (req.user?.role === 'driver' && detail.driver_id !== req.user.driverId) {
      throw new HttpError(403, '无权查看他人的任务轨迹');
    }
    res.json(ok({ route: detail.route.points, track: detail.track, alarms: detail.alarms }));
  }),
);

export default router;
