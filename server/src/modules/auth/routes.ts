import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../../db';
import { authenticate, currentUserId, signToken } from '../../middleware/auth';
import type { DriverRow, UserRow } from '../../types';
import { HttpError, asyncHandler, ok, requireString } from '../../utils/response';

const router = Router();

/** 登录：管理员 / 司机共用入口，返回 JWT 与身份信息 */
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const username = requireString(req.body?.username, '用户名');
    const password = requireString(req.body?.password, '密码');

    const user = db
      .prepare('SELECT * FROM users WHERE username = ?')
      .get(username) as UserRow | undefined;

    if (!user || !bcrypt.compareSync(password, user.password)) {
      throw new HttpError(401, '账号或密码错误');
    }

    const driver = user.driver_id
      ? (db.prepare('SELECT * FROM drivers WHERE id = ?').get(user.driver_id) as
          | DriverRow
          | undefined)
      : undefined;

    res.json(
      ok({
        token: signToken(user),
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          name: user.name,
          phone: user.phone,
          driverId: user.driver_id,
          driverName: driver?.name ?? null,
        },
      }),
    );
  }),
);

/** 当前登录用户信息（含司机档案） */
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = db
      .prepare('SELECT id, username, role, name, phone, driver_id FROM users WHERE id = ?')
      .get(currentUserId(req)) as Omit<UserRow, 'password'> | undefined;
    if (!user) throw new HttpError(404, '用户不存在');

    const driver = user.driver_id
      ? db.prepare('SELECT * FROM drivers WHERE id = ?').get(user.driver_id)
      : null;

    res.json(ok({ ...user, driver }));
  }),
);

/** 修改密码 */
router.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req, res) => {
    const oldPassword = requireString(req.body?.oldPassword, '原密码');
    const newPassword = requireString(req.body?.newPassword, '新密码');
    if (newPassword.length < 6) throw new HttpError(400, '新密码至少 6 位');

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(currentUserId(req)) as UserRow;
    if (!bcrypt.compareSync(oldPassword, user.password)) {
      throw new HttpError(400, '原密码不正确');
    }
    db.prepare('UPDATE users SET password = ? WHERE id = ?').run(
      bcrypt.hashSync(newPassword, 10),
      user.id,
    );
    res.json(ok(null, '密码修改成功'));
  }),
);

export default router;
