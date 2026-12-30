import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';

dotenv.config();

const resolveFromRoot = (p: string): string =>
  path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);

export const env = {
  port: Number(process.env.PORT ?? 3001),
  jwtSecret: process.env.JWT_SECRET ?? 'campus-bus-dev-secret',
  tokenExpiresIn: process.env.TOKEN_EXPIRES_IN ?? '12h',
  dbFile: resolveFromRoot(process.env.DB_FILE ?? './data/bus.db'),
  signatureDir: resolveFromRoot('./data/signatures'),
  /** 管理端构建产物目录，存在 index.html 时由本服务同端口托管 */
  adminDist: resolveFromRoot(process.env.ADMIN_DIST ?? '../admin/dist'),
  /** 偏离路线判定阈值（米） */
  offRouteThresholdM: Number(process.env.OFF_ROUTE_THRESHOLD_M ?? 150),
  /** 连续多少个点偏离才触发报警 */
  offRouteTriggerPoints: Number(process.env.OFF_ROUTE_TRIGGER_POINTS ?? 3),
  /** 报警冷却时间（毫秒），避免同一次偏离刷屏 */
  alarmCooldownMs: Number(process.env.ALARM_COOLDOWN_MS ?? 5 * 60 * 1000),
  deepseekApiKey: process.env.DEEPSEEK_API_KEY ?? '',
  deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com',
  deepseekModel: process.env.DEEPSEEK_MODEL ?? 'deepseek-chat',
};

export const isAgentEnabled = (): boolean => env.deepseekApiKey.trim().length > 0;

/** 管理端产物是否已构建（决定是否同端口托管页面） */
export const isAdminDistReady = (): boolean =>
  fs.existsSync(path.join(env.adminDist, 'index.html'));
