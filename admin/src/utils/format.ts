/** 2026-12-25 07:30:00 → 12-25 07:30 */
export function shortTime(value: string | null | undefined): string {
  if (!value) return '-';
  const [date, time = ''] = value.split(' ');
  const [, month, day] = date.split('-');
  return `${month}-${day} ${time.slice(0, 5)}`;
}

export function fullTime(value: string | null | undefined): string {
  if (!value) return '-';
  return value.slice(0, 16);
}

export function durationText(start: string, end: string): string {
  const ms = new Date(end.replace(' ', 'T')).getTime() - new Date(start.replace(' ', 'T')).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return '-';
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} 分钟`;
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
}

/** datetime-local 控件值（2026-12-25T07:30）→ 后端格式（2026-12-25 07:30:00） */
export function toApiTime(local: string): string {
  if (!local) return '';
  const normalized = local.replace('T', ' ');
  return normalized.length === 16 ? `${normalized}:00` : normalized;
}

/** 后端格式 → datetime-local 控件值 */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 16).replace(' ', 'T');
}

/** 相对今天偏移若干天的日期时间（用于新建任务默认值） */
export function dayOffsetInput(offsetDays: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function dateOnly(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function distanceText(meters: number | null | undefined): string {
  if (meters == null) return '-';
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}
