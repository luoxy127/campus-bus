import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import type { AuthUser, Role, UserRow } from '../types';
import { HttpError } from '../utils/response';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export interface JwtPayload {
  sub: number;
  username: string;
  role: Role;
  name: string;
  driverId: number | null;
}

export const signToken = (user: UserRow): string =>
  jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      driverId: user.driver_id,
    } satisfies JwtPayload,
    env.jwtSecret,
    { expiresIn: env.tokenExpiresIn } as jwt.SignOptions,
  );

/** 解析 Bearer Token 并挂载 req.user */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    next(new HttpError(401, '未登录或登录已过期'));
    return;
  }
  try {
    const payload = jwt.verify(token, env.jwtSecret) as unknown as JwtPayload;
    req.user = {
      id: payload.sub,
      username: payload.username,
      role: payload.role,
      name: payload.name,
      phone: null,
      driverId: payload.driverId ?? null,
    };
    next();
  } catch {
    next(new HttpError(401, '登录已过期，请重新登录'));
  }
}

/** 角色校验：受限操作（例如只有管理员能建任务） */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new HttpError(401, '未登录'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new HttpError(403, '当前身份无权执行该操作'));
      return;
    }
    next();
  };
}

/** 司机身份必须绑定司机档案 */
export function currentDriverId(req: Request): number {
  if (!req.user) throw new HttpError(401, '未登录');
  if (req.user.role !== 'driver' || !req.user.driverId) {
    throw new HttpError(403, '该操作仅限已绑定司机档案的司机账号');
  }
  return req.user.driverId;
}

export function currentUserId(req: Request): number {
  if (!req.user) throw new HttpError(401, '未登录');
  return req.user.id;
}

export const signaturePublicPath = '/uploads/signatures';
export const signatureAbsolute = (fileName: string): string =>
  path.join(env.signatureDir, fileName);

export function signatureExists(fileName: string): boolean {
  return fs.existsSync(signatureAbsolute(fileName));
}
