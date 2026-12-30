import fs from 'node:fs';
import path from 'node:path';
import { db, addTaskEvent, nowText } from '../../db';
import { env } from '../../config/env';
import type { AlarmRow, BusRow, DriverRow, LngLat, RouteRow, TaskRow, TrackPointRow } from '../../types';
import { distanceToPolyline, parsePoints } from '../../utils/geo';
import { HttpError } from '../../utils/response';
import { normalizeBusCode } from '../bus/routes';

const ACTIVE_STATUSES = ['ASSIGNED', 'CONFIRMED', 'RUNNING'];

/** 每个任务的内存态：连续偏离计数 + 报警冷却，避免数据库反复扫描 */
interface DevState {
  offCount: number;
  alerted: boolean;
  lastAlarmAt: number;
}
const devStates = new Map<number, DevState>();

const getDevState = (taskId: number): DevState => {
  let state = devStates.get(taskId);
  if (!state) {
    state = { offCount: 0, alerted: false, lastAlarmAt: 0 };
    devStates.set(taskId, state);
  }
  return state;
};

const parseTime = (value: string): number => {
  const t = new Date(value.replace(' ', 'T')).getTime();
  if (Number.isNaN(t)) throw new HttpError(400, `时间格式不正确：${value}`);
  return t;
};

/** 生成任务编号：TSK + yyyyMMdd + 3 位序号 */
export const nextTaskCode = (): string => {
  const d = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const row = db
    .prepare('SELECT COUNT(*) AS c FROM tasks WHERE code LIKE ?')
    .get(`TSK${day}%`) as { c: number };
  return `TSK${day}${String(row.c + 1).padStart(3, '0')}`;
};

const getTask = (id: number | string): TaskRow => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
  if (!task) throw new HttpError(404, '任务不存在');
  return task;
};

const getBus = (id: number): BusRow => {
  const bus = db.prepare('SELECT * FROM buses WHERE id = ?').get(id) as BusRow | undefined;
  if (!bus) throw new HttpError(400, '校车不存在');
  return bus;
};

const getDriver = (id: number): DriverRow => {
  const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as DriverRow | undefined;
  if (!driver) throw new HttpError(400, '司机不存在');
  return driver;
};

const getRoute = (id: number): RouteRow => {
  const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(id) as RouteRow | undefined;
  if (!route) throw new HttpError(400, '路线不存在');
  return route;
};

/** 车辆/司机在同一时间段是否已有未结束任务（防冲突） */
const assertNoConflict = (
  busId: number,
  driverId: number,
  startTime: string,
  endTime: string,
  excludeId = 0,
): void => {
  const rows = db
    .prepare(
      `SELECT t.*, b.plate_no, d.name AS driver_name
       FROM tasks t JOIN buses b ON b.id = t.bus_id JOIN drivers d ON d.id = t.driver_id
       WHERE t.id <> ? AND t.status IN ('ASSIGNED','CONFIRMED','RUNNING')
         AND (t.bus_id = ? OR t.driver_id = ?)`,
    )
    .all(excludeId, busId, driverId) as (TaskRow & { plate_no: string; driver_name: string })[];

  const s = parseTime(startTime);
  const e = parseTime(endTime);
  for (const row of rows) {
    const rs = parseTime(row.start_time);
    const re = parseTime(row.end_time);
    if (s < re && e > rs) {
      const who = row.bus_id === busId ? `校车 ${row.plate_no}` : `司机 ${row.driver_name}`;
      throw new HttpError(409, `${who} 在该时段已有任务（${row.code}），请调整时间`);
    }
  }
};

export interface CreateTaskInput {
  busId: number;
  driverId: number;
  routeId: number;
  startTime: string;
  endTime: string;
  remark?: string;
  createdBy?: number;
}

export const createTask = (input: CreateTaskInput): TaskRow => {
  const bus = getBus(input.busId);
  const driver = getDriver(input.driverId);
  const route = getRoute(input.routeId);

  if (parseTime(input.endTime) <= parseTime(input.startTime)) {
    throw new HttpError(400, '结束时间必须晚于开始时间');
  }
  assertNoConflict(bus.id, driver.id, input.startTime, input.endTime);

  const code = nextTaskCode();
  const info = db
    .prepare(
      `INSERT INTO tasks (code, bus_id, driver_id, route_id, start_time, end_time, status, created_by, remark)
       VALUES (?, ?, ?, ?, ?, ?, 'ASSIGNED', ?, ?)`,
    )
    .run(
      code,
      bus.id,
      driver.id,
      route.id,
      input.startTime,
      input.endTime,
      input.createdBy ?? null,
      input.remark?.trim() || null,
    );

  const taskId = Number(info.lastInsertRowid);
  addTaskEvent(
    taskId,
    'CREATE',
    `创建任务 ${code}：校车 ${bus.plate_no} / 司机 ${driver.name} / 路线 ${route.name}`,
    input.createdBy ?? null,
  );
  return getTask(taskId);
};

export const updateTask = (
  id: number,
  input: Partial<CreateTaskInput>,
  operatorId: number,
): TaskRow => {
  const task = getTask(id);
  if (['RUNNING', 'COMPLETED', 'CANCELLED'].includes(task.status)) {
    throw new HttpError(409, '任务已开始或已结束，不能修改；请先取消后重建');
  }
  const busId = input.busId ?? task.bus_id;
  const driverId = input.driverId ?? task.driver_id;
  const routeId = input.routeId ?? task.route_id;
  const startTime = input.startTime ?? task.start_time;
  const endTime = input.endTime ?? task.end_time;

  getBus(busId);
  getDriver(driverId);
  getRoute(routeId);
  if (parseTime(endTime) <= parseTime(startTime)) {
    throw new HttpError(400, '结束时间必须晚于开始时间');
  }
  assertNoConflict(busId, driverId, startTime, endTime, task.id);

  db.prepare(
    `UPDATE tasks SET bus_id = ?, driver_id = ?, route_id = ?, start_time = ?, end_time = ?, remark = ?
     WHERE id = ?`,
  ).run(
    busId,
    driverId,
    routeId,
    startTime,
    endTime,
    input.remark !== undefined ? String(input.remark).trim() || null : task.remark,
    task.id,
  );

  addTaskEvent(task.id, 'ASSIGN', `任务信息已调整：${busId}/${driverId}/${routeId}`, operatorId);
  return getTask(task.id);
};

export const cancelTask = (id: number, operatorId: number): TaskRow => {
  const task = getTask(id);
  if (['COMPLETED', 'CANCELLED'].includes(task.status)) {
    throw new HttpError(409, '任务已完成或已取消，无需再次取消');
  }
  db.prepare("UPDATE tasks SET status = 'CANCELLED' WHERE id = ?").run(task.id);
  addTaskEvent(task.id, 'CANCEL', '任务已取消', operatorId);
  devStates.delete(task.id);
  return getTask(task.id);
};

/** 扫码认定：司机用车上二维码确认「这趟任务是我的这辆车」 */
export const confirmTask = (id: number, driverId: number, rawCode: string, operatorId: number): TaskRow => {
  const task = getTask(id);
  if (task.driver_id !== driverId) throw new HttpError(403, '这不是派给你的任务');
  if (task.status !== 'ASSIGNED') {
    throw new HttpError(409, `任务当前状态为 ${task.status}，不能重复认定`);
  }
  const bus = getBus(task.bus_id);
  const code = normalizeBusCode(rawCode);
  if (!code) throw new HttpError(400, '二维码内容为空');
  if (code !== bus.bus_code) {
    throw new HttpError(400, `二维码与任务车辆不匹配（应为 ${bus.plate_no}）`);
  }

  const time = nowText();
  db.prepare("UPDATE tasks SET status = 'CONFIRMED', confirmed_at = ? WHERE id = ?").run(
    time,
    task.id,
  );
  addTaskEvent(
    task.id,
    'CONFIRM',
    `司机扫码认定成功：车辆 ${bus.plate_no}（${bus.bus_code}）`,
    operatorId,
  );
  return getTask(task.id);
};

export const startTask = (id: number, driverId: number, operatorId: number): TaskRow => {
  const task = getTask(id);
  if (task.driver_id !== driverId) throw new HttpError(403, '这不是派给你的任务');
  if (task.status !== 'CONFIRMED') {
    throw new HttpError(409, '请先扫码认定车辆，再开始接送任务');
  }
  const time = nowText();
  db.prepare("UPDATE tasks SET status = 'RUNNING', actual_start_time = ? WHERE id = ?").run(
    time,
    task.id,
  );
  db.prepare("UPDATE buses SET status = 'busy' WHERE id = ?").run(task.bus_id);
  db.prepare("UPDATE drivers SET status = 'busy' WHERE id = ?").run(task.driver_id);
  addTaskEvent(task.id, 'START', '任务开始，路线跟踪已启动', operatorId);
  devStates.set(task.id, { offCount: 0, alerted: false, lastAlarmAt: 0 });
  return getTask(task.id);
};

export interface TrackPointInput {
  lng: number;
  lat: number;
  speed?: number;
  accuracy?: number;
}

export interface TrackResult {
  accepted: number;
  offRoute: boolean;
  distance: number;
  alarmTriggered: boolean;
  alarmId?: number;
  message: string;
}

/** 上报轨迹点：逐点计算到路线距离，连续偏离触发报警 */
export const reportTrack = (
  id: number,
  driverId: number,
  points: TrackPointInput[],
): TrackResult => {
  const task = getTask(id);
  if (task.driver_id !== driverId) throw new HttpError(403, '这不是派给你的任务');
  if (task.status !== 'RUNNING') throw new HttpError(409, '任务未在进行中，无法上报轨迹');
  if (!Array.isArray(points) || points.length === 0) throw new HttpError(400, '没有可上报的轨迹点');

  const route = getRoute(task.route_id);
  const line = parsePoints(route.points) as LngLat[];
  const state = getDevState(task.id);

  const insert = db.prepare(
    `INSERT INTO track_points (task_id, lng, lat, speed, accuracy, distance_to_route, is_off_route)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );

  let lastDistance = 0;
  let lastOff = false;
  let alarmTriggered = false;
  let alarmId: number | undefined;
  let message = '轨迹已记录';

  const tx = db.transaction((list: TrackPointInput[]) => {
    for (const p of list) {
      const lng = Number(p.lng);
      const lat = Number(p.lat);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;

      const distance = distanceToPolyline([lng, lat], line);
      const off = distance > env.offRouteThresholdM;
      insert.run(
        task.id,
        lng,
        lat,
        Number.isFinite(Number(p.speed)) ? Number(p.speed) : null,
        Number.isFinite(Number(p.accuracy)) ? Number(p.accuracy) : null,
        Math.round(distance),
        off ? 1 : 0,
      );

      lastDistance = distance;
      lastOff = off;

      if (off) {
        state.offCount += 1;
      } else {
        if (state.alerted) {
          addTaskEvent(task.id, 'BACK_ON_ROUTE', `车辆已回到路线，偏离解除（距路线 ${Math.round(distance)} 米）`);
        }
        state.offCount = 0;
        state.alerted = false;
      }

      const cooldownOk = Date.now() - state.lastAlarmAt > env.alarmCooldownMs;
      if (state.offCount >= env.offRouteTriggerPoints && !state.alerted && cooldownOk) {
        const text = `车辆偏离路线 ${Math.round(distance)} 米（连续 ${state.offCount} 个点超阈值 ${env.offRouteThresholdM} 米）`;
        const alarmInfo = db
          .prepare(
            `INSERT INTO alarms (task_id, type, lng, lat, distance, message, status)
             VALUES (?, 'off_route', ?, ?, ?, ?, 'PENDING')`,
          )
          .run(task.id, lng, lat, Math.round(distance), text);
        alarmTriggered = true;
        alarmId = Number(alarmInfo.lastInsertRowid);
        state.alerted = true;
        state.lastAlarmAt = Date.now();
        addTaskEvent(task.id, 'OFF_ROUTE', text);
        message = text;
      }
    }
  });

  tx(points);
  return {
    accepted: points.length,
    offRoute: lastOff,
    distance: Math.round(lastDistance),
    alarmTriggered,
    alarmId,
    message,
  };
};

/** 手写签名提交 = 完成任务 */
export const submitSignature = (
  id: number,
  driverId: number,
  imageBase64: string,
  operatorId: number,
): { task: TaskRow; signatureFile: string } => {
  const task = getTask(id);
  if (task.driver_id !== driverId) throw new HttpError(403, '这不是派给你的任务');
  if (task.status === 'COMPLETED') throw new HttpError(409, '任务已完成，无需重复签名');
  if (task.status !== 'RUNNING') throw new HttpError(409, '请先开始任务，再提交签名');

  const base64 = imageBase64.includes(',') ? imageBase64.split(',').pop() ?? '' : imageBase64;
  if (base64.length < 100) throw new HttpError(400, '签名图片数据为空');
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) throw new HttpError(400, '签名图片解析失败');

  const fileName = `task-${task.id}-${Date.now()}.png`;
  fs.writeFileSync(path.join(env.signatureDir, fileName), buffer);

  const time = nowText();
  const tx = db.transaction(() => {
    db.prepare("UPDATE tasks SET status = 'COMPLETED', actual_end_time = ? WHERE id = ?").run(
      time,
      task.id,
    );
    db.prepare('INSERT INTO signatures (task_id, driver_id, image_path) VALUES (?, ?, ?)').run(
      task.id,
      driverId,
      fileName,
    );
    db.prepare("UPDATE buses SET status = 'idle' WHERE id = ?").run(task.bus_id);
    db.prepare("UPDATE drivers SET status = 'available' WHERE id = ?").run(task.driver_id);
    addTaskEvent(task.id, 'FINISH', `司机手写签名确认，任务完成（签名：${fileName}）`, operatorId);
  });
  tx();
  devStates.delete(task.id);

  return { task: getTask(task.id), signatureFile: fileName };
};

/** 任务详情：含车辆/司机/路线/轨迹/报警/事件/签名 */
export const getTaskDetail = (id: number | string) => {
  const task = getTask(id);
  const bus = db.prepare('SELECT id, plate_no, model, capacity, bus_code FROM buses WHERE id = ?').get(task.bus_id);
  const driver = db
    .prepare('SELECT id, name, phone, license_no FROM drivers WHERE id = ?')
    .get(task.driver_id);
  const routeRow = db.prepare('SELECT * FROM routes WHERE id = ?').get(task.route_id) as RouteRow;
  const routePoints = parsePoints(routeRow.points) as LngLat[];
  const route = {
    ...routeRow,
    points: routePoints,
    // 司机端是 uni-app x / UTS，取不出二维数组元素，额外给一份对象数组方便映射
    pointsLatLng: routePoints.map(([lng, lat]) => ({ lng, lat })),
  };

  const events = db
    .prepare('SELECT * FROM task_events WHERE task_id = ? ORDER BY id ASC')
    .all(task.id);
  const track = db
    .prepare('SELECT * FROM track_points WHERE task_id = ? ORDER BY id ASC')
    .all(task.id) as TrackPointRow[];
  const alarms = db
    .prepare('SELECT * FROM alarms WHERE task_id = ? ORDER BY id DESC')
    .all(task.id) as AlarmRow[];
  const signature = db
    .prepare('SELECT * FROM signatures WHERE task_id = ? ORDER BY id DESC LIMIT 1')
    .get(task.id) as { id: number; image_path: string; created_at: string } | undefined;

  return {
    ...task,
    bus,
    driver,
    route,
    events,
    track,
    alarms,
    signature: signature
      ? { ...signature, url: `/uploads/signatures/${signature.image_path}` }
      : null,
    latestPoint: track.length ? track[track.length - 1] : null,
  };
};

export const listTasks = (filters: {
  status?: string;
  driverId?: number;
  busId?: number;
  routeId?: number;
  dateFrom?: string;
  dateTo?: string;
  keyword?: string;
  page: number;
  size: number;
}) => {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.status) {
    where.push('t.status = ?');
    params.push(filters.status);
  }
  if (filters.driverId) {
    where.push('t.driver_id = ?');
    params.push(filters.driverId);
  }
  if (filters.busId) {
    where.push('t.bus_id = ?');
    params.push(filters.busId);
  }
  if (filters.routeId) {
    where.push('t.route_id = ?');
    params.push(filters.routeId);
  }
  if (filters.dateFrom) {
    where.push('date(t.start_time) >= date(?)');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    where.push('date(t.start_time) <= date(?)');
    params.push(filters.dateTo);
  }
  if (filters.keyword) {
    where.push('(t.code LIKE ? OR b.plate_no LIKE ? OR d.name LIKE ? OR r.name LIKE ?)');
    const like = `%${filters.keyword}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const baseSql = `FROM tasks t
    JOIN buses b   ON b.id = t.bus_id
    JOIN drivers d ON d.id = t.driver_id
    JOIN routes r  ON r.id = t.route_id
    ${whereSql}`;

  const total = (db.prepare(`SELECT COUNT(*) AS c ${baseSql}`).get(...params) as { c: number }).c;

  const list = db
    .prepare(
      `SELECT t.*, b.plate_no, b.model AS bus_model, d.name AS driver_name, d.phone AS driver_phone,
              r.name AS route_name, r.start_name, r.end_name,
              (SELECT COUNT(*) FROM alarms a WHERE a.task_id = t.id AND a.status = 'PENDING') AS pending_alarms
       ${baseSql}
       ORDER BY datetime(t.start_time) DESC, t.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, filters.size, (filters.page - 1) * filters.size);

  return { list, total, page: filters.page, size: filters.size };
};

/** 司机端轮询：任务最新状态 + 未处理报警 */
export const getTaskLive = (id: number, driverId: number) => {
  const task = getTask(id);
  if (task.driver_id !== driverId) throw new HttpError(403, '这不是派给你的任务');
  const track = db
    .prepare('SELECT * FROM track_points WHERE task_id = ? ORDER BY id DESC LIMIT 1')
    .get(task.id) as TrackPointRow | undefined;
  const pendingAlarms = db
    .prepare("SELECT * FROM alarms WHERE task_id = ? AND status = 'PENDING' ORDER BY id DESC")
    .all(task.id) as AlarmRow[];
  return {
    id: task.id,
    status: task.status,
    latestPoint: track ?? null,
    pendingAlarms,
    offRouteCount: getDevState(task.id).offCount,
  };
};

/** 仪表盘统计 */
export const getOverview = () => {
  const statusRows = db
    .prepare('SELECT status, COUNT(*) AS c FROM tasks GROUP BY status')
    .all() as { status: string; c: number }[];
  const statusMap: Record<string, number> = {
    ASSIGNED: 0,
    CONFIRMED: 0,
    RUNNING: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  statusRows.forEach((r) => {
    statusMap[r.status] = r.c;
  });

  const today = db
    .prepare("SELECT COUNT(*) AS c FROM tasks WHERE date(start_time) = date('now','localtime')")
    .get() as { c: number };
  const pendingAlarms = db
    .prepare("SELECT COUNT(*) AS c FROM alarms WHERE status = 'PENDING'")
    .get() as { c: number };
  const totals = db
    .prepare('SELECT (SELECT COUNT(*) FROM buses) AS buses, (SELECT COUNT(*) FROM drivers) AS drivers, (SELECT COUNT(*) FROM routes) AS routes')
    .get() as { buses: number; drivers: number; routes: number };

  const rawTrend = db
    .prepare(
      `SELECT date(start_time) AS day, COUNT(*) AS total,
              SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
       FROM tasks
       WHERE date(start_time) >= date('now','localtime','-6 day')
       GROUP BY date(start_time) ORDER BY day`,
    )
    .all() as { day: string; total: number; completed: number }[];

  // 补齐最近 7 天：没任务的日子补 0，保证柱状图每天一根柱
  const trendMap = new Map(rawTrend.map((r) => [r.day, r]));
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  const trend: { day: string; total: number; completed: number }[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const day = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const hit = trendMap.get(day);
    trend.push({ day, total: hit?.total ?? 0, completed: hit?.completed ?? 0 });
  }

  const topDrivers = db
    .prepare(
      `SELECT d.name, COUNT(*) AS total,
              SUM(CASE WHEN t.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
       FROM tasks t JOIN drivers d ON d.id = t.driver_id
       GROUP BY t.driver_id ORDER BY total DESC LIMIT 5`,
    )
    .all() as { name: string; total: number; completed: number }[];

  const recentAlarms = db
    .prepare(
      `SELECT a.*, t.code, b.plate_no, d.name AS driver_name
       FROM alarms a JOIN tasks t ON t.id = a.task_id
       JOIN buses b ON b.id = t.bus_id JOIN drivers d ON d.id = t.driver_id
       ORDER BY a.id DESC LIMIT 5`,
    )
    .all();

  return {
    status: statusMap,
    todayTasks: today.c,
    pendingAlarms: pendingAlarms.c,
    totals,
    trend,
    topDrivers,
    recentAlarms,
  };
};

export { ACTIVE_STATUSES };
