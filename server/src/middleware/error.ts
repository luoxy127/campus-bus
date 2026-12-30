import type { NextFunction, Request, Response } from 'express';
import { HttpError, fail } from '../utils/response';

export function notFound(req: Request, res: Response): void {
  res.status(404).json(fail(404, `接口不存在：${req.method} ${req.path}`));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof HttpError) {
    res.status(err.status).json(fail(err.code, err.message));
    return;
  }
  const message = err instanceof Error ? err.message : '服务器内部错误';
  console.error('[error]', err);
  res.status(500).json(fail(500, message));
}

/** 简易请求日志 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - started;
    if (req.path.startsWith('/api')) {
      console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`);
    }
  });
  next();
}
