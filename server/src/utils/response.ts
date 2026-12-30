import type { NextFunction, Request, Response } from 'express';

export interface ApiBody<T = unknown> {
  code: number;
  message: string;
  data: T | null;
}

export const ok = <T>(data: T, message = 'ok'): ApiBody<T> => ({ code: 0, message, data });
export const fail = (code: number, message: string): ApiBody<null> => ({ code, message, data: null });

/** 业务异常：统一由 errorHandler 转成 { code, message } */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = status,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** 包装 async 路由，避免 Express 4 捕获不到 Promise 异常 */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

export function parseIntParam(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${field} 不能为空`);
  }
  return value.trim();
}
