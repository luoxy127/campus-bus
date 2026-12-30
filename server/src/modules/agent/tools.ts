import { db } from '../../db';
import type { AuthUser, TaskRow } from '../../types';
import { getTaskDetail, listTasks } from '../task/task.service';

/**
 * Agent 可调用的「数据库 API」工具集合。
 * 关键点：所有查询强制按当前登录身份做数据隔离——司机只能查到自己的任务。
 */

export const AGENT_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'query_tasks',
      description:
        '按条件查询接送任务列表。可用于“我今天的任务”“进行中的任务”“去福州南站的任务”等问题。',
      parameters: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['ASSIGNED', 'CONFIRMED', 'RUNNING', 'COMPLETED', 'CANCELLED'],
            description:
              '任务状态：ASSIGNED=待扫码认定，CONFIRMED=已认定待开始，RUNNING=进行中，COMPLETED=已完成，CANCELLED=已取消',
          },
          dateFrom: { type: 'string', description: '开始日期下界，格式 YYYY-MM-DD' },
          dateTo: { type: 'string', description: '开始日期上界，格式 YYYY-MM-DD' },
          dateRange: {
            type: 'string',
            enum: ['today', 'yesterday', 'tomorrow', 'thisWeek', 'last7days', 'all'],
            description:
              '相对时间范围，优先使用这个参数而不是自己算日期：today=今天，yesterday=昨天，tomorrow=明天，thisWeek=本周（周一到周日），last7days=最近7天，all=不限时间',
          },
          keyword: { type: 'string', description: '任务编号/车牌/路线名关键词' },
          limit: { type: 'number', description: '返回条数上限，默认 10' },
        },
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_task_detail',
      description: '查询单个任务的详细信息（含车辆、路线、签到认定时间、偏离报警、签名等）。',
      parameters: {
        type: 'object',
        properties: {
          code: { type: 'string', description: '任务编号，例如 TSK20261225001' },
        },
        required: ['code'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_task_stats',
      description: '统计任务数量：各状态数量、今日任务数、未处理报警数。用于“我有多少任务”这类问题。',
      parameters: {
        type: 'object',
        properties: {
          days: { type: 'number', description: '统计最近多少天，默认 7' },
        },
      },
    },
  },
];

const statusText: Record<string, string> = {
  ASSIGNED: '待认定',
  CONFIRMED: '已认定',
  RUNNING: '进行中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
};

interface CompactTask {
  code: string;
  status: string;
  statusText: string;
  startTime: string;
  endTime: string;
  bus: string;
  driver: string;
  route: string;
}

const toCompact = (row: Record<string, unknown>): CompactTask => ({
  code: String(row.code),
  status: String(row.status),
  statusText: statusText[String(row.status)] ?? String(row.status),
  startTime: String(row.start_time),
  endTime: String(row.end_time),
  bus: String(row.plate_no ?? ''),
  driver: String(row.driver_name ?? ''),
  route: String(row.route_name ?? ''),
});

const pad2 = (n: number): string => String(n).padStart(2, '0');
const fmtDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/**
 * 把「今天/明天/本周」这类相对时间在后端换算成具体日期，
 * 避免让大模型自己算日期（模型没有可靠的“今天”概念，容易算错）。
 */
function resolveDateRange(key: string): { dateFrom?: string; dateTo?: string } {
  const now = new Date();
  if (key === 'today') return { dateFrom: fmtDate(now), dateTo: fmtDate(now) };

  if (key === 'yesterday') {
    const d = new Date(now);
    d.setDate(now.getDate() - 1);
    return { dateFrom: fmtDate(d), dateTo: fmtDate(d) };
  }
  if (key === 'tomorrow') {
    const d = new Date(now);
    d.setDate(now.getDate() + 1);
    return { dateFrom: fmtDate(d), dateTo: fmtDate(d) };
  }
  if (key === 'thisWeek') {
    const day = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { dateFrom: fmtDate(monday), dateTo: fmtDate(sunday) };
  }
  if (key === 'last7days') {
    const from = new Date(now);
    from.setDate(now.getDate() - 6);
    return { dateFrom: fmtDate(from), dateTo: fmtDate(now) };
  }
  return {};
}

/** 执行 Agent 工具调用，返回给模型看的结果 + 给前端展示的结构化数据 */
export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  user: AuthUser,
): Promise<{ payload: unknown; tasks?: CompactTask[] }> {
  const driverId = user.role === 'driver' ? user.driverId ?? -1 : undefined;

  if (name === 'query_tasks') {
    const rangeArg =
      typeof args.dateRange === 'string' ? resolveDateRange(args.dateRange) : ({} as {
        dateFrom?: string;
        dateTo?: string;
      });
    const result = listTasks({
      status: typeof args.status === 'string' ? args.status : undefined,
      driverId,
      dateFrom: typeof args.dateFrom === 'string' ? args.dateFrom : rangeArg.dateFrom,
      dateTo: typeof args.dateTo === 'string' ? args.dateTo : rangeArg.dateTo,
      keyword: typeof args.keyword === 'string' ? args.keyword : undefined,
      page: 1,
      size: Math.min(20, Number(args.limit) || 10),
    });
    const tasks = (result.list as Record<string, unknown>[]).map(toCompact);
    return {
      tasks,
      payload: { total: result.total, count: tasks.length, tasks },
    };
  }

  if (name === 'get_task_detail') {
    const code = String(args.code ?? '').trim();
    const row = db.prepare('SELECT * FROM tasks WHERE code = ?').get(code) as TaskRow | undefined;
    if (!row) return { payload: { error: `未找到任务 ${code}` } };
    if (driverId !== undefined && row.driver_id !== driverId) {
      return { payload: { error: '该任务不属于当前司机，无权查看' } };
    }
    const detail = getTaskDetail(row.id);
    return {
      payload: {
        code: detail.code,
        status: detail.status,
        statusText: statusText[detail.status],
        startTime: detail.start_time,
        endTime: detail.end_time,
        bus: detail.bus,
        route: { name: detail.route.name, start: detail.route.start_name, end: detail.route.end_name },
        confirmedAt: detail.confirmed_at,
        actualStartTime: detail.actual_start_time,
        actualEndTime: detail.actual_end_time,
        trackPoints: detail.track.length,
        offRoutePoints: detail.track.filter((p) => p.is_off_route === 1).length,
        alarms: detail.alarms.length,
        signed: Boolean(detail.signature),
      },
    };
  }

  if (name === 'get_task_stats') {
    const driverFilter = driverId !== undefined ? 'AND driver_id = ?' : '';
    const params = driverId !== undefined ? [driverId] : [];
    const rows = db
      .prepare(`SELECT status, COUNT(*) AS c FROM tasks WHERE 1=1 ${driverFilter} GROUP BY status`)
      .all(...params) as { status: string; c: number }[];
    const byStatus: Record<string, number> = {};
    rows.forEach((r) => {
      byStatus[statusText[r.status] ?? r.status] = r.c;
    });
    const today = db
      .prepare(
        `SELECT COUNT(*) AS c FROM tasks WHERE date(start_time) = date('now','localtime') ${driverFilter}`,
      )
      .get(...params) as { c: number };
    const pendingAlarms = db
      .prepare(
        `SELECT COUNT(*) AS c FROM alarms a JOIN tasks t ON t.id = a.task_id
         WHERE a.status = 'PENDING' ${driverId !== undefined ? 'AND t.driver_id = ?' : ''}`,
      )
      .get(...params) as { c: number };
    return {
      payload: {
        总数: rows.reduce((sum, r) => sum + r.c, 0),
        各状态: byStatus,
        今日任务: today.c,
        未处理报警数: pendingAlarms.c,
      },
    };
  }

  return { payload: { error: `未知工具：${name}` } };
}
