import type { TaskStatus } from '@/api/types';

export const statusMeta: Record<
  TaskStatus,
  { label: string; badge: string; dot: string; step: number }
> = {
  ASSIGNED: {
    label: '待认定',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
    step: 1,
  },
  CONFIRMED: {
    label: '已认定',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'bg-sky-500',
    step: 2,
  },
  RUNNING: {
    label: '进行中',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    step: 3,
  },
  COMPLETED: {
    label: '已完成',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    step: 4,
  },
  CANCELLED: {
    label: '已取消',
    badge: 'bg-red-50 text-red-600 border-red-200',
    dot: 'bg-red-400',
    step: 0,
  },
};

export const statusOrder: TaskStatus[] = [
  'ASSIGNED',
  'CONFIRMED',
  'RUNNING',
  'COMPLETED',
  'CANCELLED',
];

export const busStatusMeta: Record<string, { label: string; badge: string }> = {
  idle: { label: '空闲', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  busy: { label: '运行中', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  maintenance: { label: '维修中', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
};

export const driverStatusMeta: Record<string, { label: string; badge: string }> = {
  available: { label: '可派单', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  busy: { label: '执行中', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  off: { label: '休假', badge: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export const eventMeta: Record<string, { label: string; icon: string; color: string }> = {
  CREATE: { label: '创建任务', icon: '①', color: 'bg-slate-400' },
  ASSIGN: { label: '调整派单', icon: '②', color: 'bg-sky-500' },
  CONFIRM: { label: '扫码认定', icon: '③', color: 'bg-indigo-500' },
  START: { label: '开始任务', icon: '④', color: 'bg-emerald-500' },
  OFF_ROUTE: { label: '路线偏离', icon: '!', color: 'bg-red-500' },
  BACK_ON_ROUTE: { label: '回到路线', icon: '↩', color: 'bg-teal-500' },
  FINISH: { label: '签名完成', icon: '✓', color: 'bg-violet-500' },
  CANCEL: { label: '取消任务', icon: '×', color: 'bg-slate-400' },
};

export const alarmTypeMeta: Record<string, string> = {
  off_route: '路线偏离',
  long_stop: '长时间停留',
  sos: '紧急求助',
};
