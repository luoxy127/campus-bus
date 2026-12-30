/**
 * 演示数据初始化：npm run seed        （已有数据时跳过）
 *                  npm run seed -- --force （清空后重新生成）
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import bcrypt from 'bcryptjs';
import { db, addTaskEvent, ensureDefaultAdmin } from './index';
import { env } from '../config/env';
import { interpolateLine, polylineLength } from '../utils/geo';
import type { LngLat } from '../types';

const force = process.argv.includes('--force');

/* ------------------------- 生成一张签名示例 PNG ------------------------- */
const crcTable = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (buf: Buffer): number => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const pngChunk = (type: string, data: Buffer): Buffer => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
};

function writeSignaturePng(filePath: string): void {
  const width = 640;
  const height = 220;
  const raw = Buffer.alloc((width * 3 + 1) * height, 255);
  for (let y = 0; y < height; y += 1) raw[y * (width * 3 + 1)] = 0;

  const setPixel = (x: number, y: number): void => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const offset = y * (width * 3 + 1) + 1 + x * 3;
    raw[offset] = 30;
    raw[offset + 1] = 40;
    raw[offset + 2] = 80;
  };

  for (let x = 60; x < width - 60; x += 1) {
    const t = (x - 60) / (width - 120);
    const y = 120 + Math.sin(t * Math.PI * 3.2) * 42 - Math.sin(t * Math.PI * 7) * 14;
    for (let d = -2; d <= 2; d += 1) setPixel(x, Math.round(y) + d);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

/* ------------------------------ 工具函数 ------------------------------ */
const pad = (n: number): string => String(n).padStart(2, '0');

function dateTime(dayOffset: number, hhmm: string): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hhmm}:00`;
}

const dateOnly = (dayOffset: number): string => dateTime(dayOffset, '00:00').slice(0, 10);

/** 当天从 hour:minute 起偏移 addMinutes 分钟的完整时间（自动进位） */
function clockOffset(hour: number, minute: number, addMinutes: number): string {
  const total = hour * 60 + minute + addMinutes;
  return `${dateOnly(0)} ${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}:00`;
}

/* ------------------------------- 主流程 ------------------------------- */
function resetAll(): void {
  db.exec(`
    DELETE FROM signatures; DELETE FROM alarms; DELETE FROM track_points;
    DELETE FROM task_events; DELETE FROM tasks; DELETE FROM routes;
    DELETE FROM users WHERE role = 'driver'; DELETE FROM drivers; DELETE FROM buses;
  `);
}

function seedRoutes(): Record<string, number> {
  const routeDefs = [
    {
      key: 'south-station',
      name: '旗山校区 → 福州南站',
      start: '福建师范大学旗山校区',
      end: '福州南站',
      waypoints: [
        [119.196, 26.03],
        [119.208, 26.018],
        [119.238, 26.005],
        [119.286, 25.992],
        [119.322, 25.986],
      ] as LngLat[],
      durationMin: 35,
    },
    {
      key: 'metro',
      name: '旗山校区 → 大学城地铁站',
      start: '福建师范大学旗山校区',
      end: '大学城地铁站',
      waypoints: [
        [119.196, 26.03],
        [119.192, 26.042],
        [119.187, 26.052],
        [119.183, 26.06],
      ] as LngLat[],
      durationMin: 12,
    },
    {
      key: 'cangshan',
      name: '旗山校区 → 仓山校区',
      start: '福建师范大学旗山校区',
      end: '福建师范大学仓山校区',
      waypoints: [
        [119.196, 26.03],
        [119.212, 26.028],
        [119.246, 26.019],
        [119.288, 26.028],
        [119.318, 26.038],
      ] as LngLat[],
      durationMin: 42,
    },
  ];

  const ids: Record<string, number> = {};
  for (const def of routeDefs) {
    const points = interpolateLine(def.waypoints, 8);
    const info = db
      .prepare(
        'INSERT INTO routes (name, start_name, end_name, distance_m, duration_min, points, remark) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        def.name,
        def.start,
        def.end,
        polylineLength(points),
        def.durationMin,
        JSON.stringify(points),
        '演示数据',
      );
    ids[def.key] = Number(info.lastInsertRowid);
  }
  return ids;
}

function seedBuses(): Record<string, number> {
  const defs = [
    { key: 'b1', plate: '闽A12345', model: '宇通 ZK6879', capacity: 45, status: 'idle' },
    { key: 'b2', plate: '闽A23456', model: '金旅 XML6700', capacity: 35, status: 'idle' },
    { key: 'b3', plate: '闽A34567', model: '金龙 XMQ6802', capacity: 50, status: 'idle' },
    { key: 'b4', plate: '闽A45678', model: '宇通 ZK6115', capacity: 55, status: 'idle' },
    { key: 'b5', plate: '闽A56789', model: '中通 LCK6108', capacity: 48, status: 'maintenance' },
  ];
  const ids: Record<string, number> = {};
  defs.forEach((def, index) => {
    const code = `BUS-${(index + 1).toString().padStart(2, '0')}${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const info = db
      .prepare(
        'INSERT INTO buses (plate_no, model, capacity, bus_code, status, remark) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(def.plate, def.model, def.capacity, code, def.status, '演示数据');
    ids[def.key] = Number(info.lastInsertRowid);
  });
  return ids;
}

function seedDrivers(): Record<string, number> {
  const defs = [
    { key: 'd1', name: '陈明', phone: '13900000001', license: '350102198605121234', status: 'busy' },
    { key: 'd2', name: '林芳', phone: '13900000002', license: '350102199003082345', status: 'available' },
    { key: 'd3', name: '黄志强', phone: '13900000003', license: '350102198711203456', status: 'available' },
    { key: 'd4', name: '王海', phone: '13900000004', license: '350102199208154567', status: 'available' },
    { key: 'd5', name: '郑小雨', phone: '13900000005', license: '350102199506225678', status: 'off' },
  ];
  const ids: Record<string, number> = {};
  defs.forEach((def, index) => {
    const info = db
      .prepare('INSERT INTO drivers (name, phone, license_no, status, remark) VALUES (?, ?, ?, ?, ?)')
      .run(def.name, def.phone, def.license, def.status, '演示数据');
    const driverId = Number(info.lastInsertRowid);
    ids[def.key] = driverId;
    db.prepare(
      "INSERT INTO users (username, password, role, name, phone, driver_id) VALUES (?, ?, 'driver', ?, ?, ?)",
    ).run(`driver${index + 1}`, bcrypt.hashSync('123456', 10), def.name, def.phone, driverId);
  });
  return ids;
}

interface SeedTask {
  code: string;
  busId: number;
  driverId: number;
  routeId: number;
  start: string;
  end: string;
  status: string;
  confirmedAt?: string;
  actualStart?: string;
  actualEnd?: string;
  remark: string;
}

function insertTask(task: SeedTask): number {
  const info = db
    .prepare(
      `INSERT INTO tasks (code, bus_id, driver_id, route_id, start_time, end_time, status, confirmed_at, actual_start_time, actual_end_time, created_by, remark)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    )
    .run(
      task.code,
      task.busId,
      task.driverId,
      task.routeId,
      task.start,
      task.end,
      task.status,
      task.confirmedAt ?? null,
      task.actualStart ?? null,
      task.actualEnd ?? null,
      task.remark,
    );
  const taskId = Number(info.lastInsertRowid);
  addTaskEvent(taskId, 'CREATE', `创建任务 ${task.code}`, 1);
  return taskId;
}

function routePoints(routeId: number): LngLat[] {
  const row = db.prepare('SELECT points FROM routes WHERE id = ?').get(routeId) as { points: string };
  return JSON.parse(row.points) as LngLat[];
}

function insertTrack(
  taskId: number,
  routeId: number,
  ratio: number,
  offRouteFrom = -1,
  offRouteTo = -1,
): void {
  const points = routePoints(routeId);
  const count = Math.max(2, Math.floor(points.length * ratio));
  const insert = db.prepare(
    `INSERT INTO track_points (task_id, lng, lat, speed, accuracy, distance_to_route, is_off_route, reported_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (let i = 0; i < count; i += 1) {
    const [lng, lat] = points[i];
    const jitterLng = (Math.random() - 0.5) * 0.0002;
    const jitterLat = (Math.random() - 0.5) * 0.0002;
    const off = i >= offRouteFrom && i <= offRouteTo && offRouteFrom >= 0;
    const offset = off ? 0.0022 : 0;
    insert.run(
      taskId,
      lng + jitterLng + offset,
      lat + jitterLat,
      off ? 42 : 38,
      12,
      off ? 232 : Math.round(Math.random() * 40 + 8),
      off ? 1 : 0,
      clockOffset(7, 32, i * 2),
    );
  }
}

function seedTasks(routeIds: Record<string, number>, busIds: Record<string, number>, driverIds: Record<string, number>): void {
  // 1) 今天进行中：已扫码认定 + 有轨迹 + 已触发偏离报警
  const runningId = insertTask({
    code: `TSK${dateOnly(0).replace(/-/g, '')}001`,
    busId: busIds.b1,
    driverId: driverIds.d1,
    routeId: routeIds['south-station'],
    start: dateTime(0, '07:30'),
    end: dateTime(0, '08:20'),
    status: 'RUNNING',
    confirmedAt: dateTime(0, '07:26'),
    actualStart: dateTime(0, '07:32'),
    remark: '早班送站，一班学生 32 人',
  });
  addTaskEvent(runningId, 'CONFIRM', '司机扫码认定成功', 6);
  addTaskEvent(runningId, 'START', '任务开始，路线跟踪已启动', 6);
  insertTrack(runningId, routeIds['south-station'], 0.7, 12, 16);
  const alarmInfo = db
    .prepare(
      `INSERT INTO alarms (task_id, type, lng, lat, distance, message, status)
       VALUES (?, 'off_route', ?, ?, ?, ?, 'PENDING')`,
    )
    .run(runningId, 119.245, 26.008, 232, '车辆偏离路线 232 米（连续 5 个点超阈值 150 米）');
  addTaskEvent(
    runningId,
    'OFF_ROUTE',
    '车辆偏离路线 232 米（连续 5 个点超阈值 150 米）',
    null,
  );
  console.log(`  · 进行中任务 ${runningId} 已生成偏离报警 #${alarmInfo.lastInsertRowid}`);

  // 2) 今天待认定
  insertTask({
    code: `TSK${dateOnly(0).replace(/-/g, '')}002`,
    busId: busIds.b2,
    driverId: driverIds.d1,
    routeId: routeIds.metro,
    start: dateTime(0, '11:30'),
    end: dateTime(0, '12:10'),
    status: 'ASSIGNED',
    remark: '中午接学生回校区',
  });

  // 3) 今天已认定待开始
  const confirmedId = insertTask({
    code: `TSK${dateOnly(0).replace(/-/g, '')}003`,
    busId: busIds.b3,
    driverId: driverIds.d3,
    routeId: routeIds.cangshan,
    start: dateTime(0, '16:30'),
    end: dateTime(0, '17:20'),
    status: 'CONFIRMED',
    confirmedAt: dateTime(0, '09:05'),
    remark: '下午跨校区班车',
  });
  addTaskEvent(confirmedId, 'CONFIRM', '司机扫码认定成功', 8);

  // 4) 明天待派发
  insertTask({
    code: `TSK${dateOnly(1).replace(/-/g, '')}001`,
    busId: busIds.b1,
    driverId: driverIds.d2,
    routeId: routeIds['south-station'],
    start: dateTime(1, '07:30'),
    end: dateTime(1, '08:20'),
    status: 'ASSIGNED',
    remark: '次日早班',
  });

  // 5) 昨天已完成（含轨迹与签名）
  const doneId = insertTask({
    code: `TSK${dateOnly(-1).replace(/-/g, '')}001`,
    busId: busIds.b4,
    driverId: driverIds.d4,
    routeId: routeIds.metro,
    start: dateTime(-1, '07:30'),
    end: dateTime(-1, '08:10'),
    status: 'COMPLETED',
    confirmedAt: dateTime(-1, '07:24'),
    actualStart: dateTime(-1, '07:31'),
    actualEnd: dateTime(-1, '08:05'),
    remark: '常规接送',
  });
  addTaskEvent(doneId, 'CONFIRM', '司机扫码认定成功', 9);
  addTaskEvent(doneId, 'START', '任务开始，路线跟踪已启动', 9);
  insertTrack(doneId, routeIds.metro, 1);
  addTaskEvent(doneId, 'FINISH', '司机手写签名确认，任务完成', 9);

  const signatureFile = 'seed-signature.png';
  writeSignaturePng(path.join(env.signatureDir, signatureFile));
  db.prepare('INSERT INTO signatures (task_id, driver_id, image_path) VALUES (?, ?, ?)').run(
    doneId,
    driverIds.d4,
    signatureFile,
  );

  const handledAlarm = db
    .prepare(
      `INSERT INTO alarms (task_id, type, lng, lat, distance, message, status, handled_by, handled_at)
       VALUES (?, 'off_route', ?, ?, ?, ?, 'HANDLED', 1, ?)`,
    )
    .run(doneId, 119.19, 26.045, 168, '车辆偏离路线 168 米（已核实为绕行施工路段）', dateTime(-1, '07:50'));
  console.log(`  · 已完成任务 ${doneId}，含签名与已处理报警 #${handledAlarm.lastInsertRowid}`);

  // 6) 昨天已取消
  insertTask({
    code: `TSK${dateOnly(-1).replace(/-/g, '')}002`,
    busId: busIds.b5,
    driverId: driverIds.d5,
    routeId: routeIds.cangshan,
    start: dateTime(-1, '17:00'),
    end: dateTime(-1, '17:50'),
    status: 'CANCELLED',
    remark: '车辆保养，任务取消',
  });
}

function main(): void {
  ensureDefaultAdmin();
  const existing = db.prepare('SELECT COUNT(*) AS c FROM buses').get() as { c: number };
  if (existing.c > 0 && !force) {
    console.log('[seed] 已存在数据，跳过。需要重建请执行：npm run seed -- --force');
    return;
  }
  if (force) resetAll();

  const routeIds = seedRoutes();
  const busIds = seedBuses();
  const driverIds = seedDrivers();
  seedTasks(routeIds, busIds, driverIds);

  console.log('==============================================');
  console.log('  演示数据初始化完成');
  console.log('  管理员：admin / admin123');
  console.log('  司机：driver1 ~ driver5 / 123456');
  console.log(`  校车 ${Object.keys(busIds).length} 辆，司机 ${Object.keys(driverIds).length} 人，路线 ${Object.keys(routeIds).length} 条`);
  console.log('==============================================');
}

main();
