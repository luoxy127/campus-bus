import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { asyncHandler, ok } from '../../utils/response';
import { getOverview } from '../task/task.service';

const router = Router();
router.use(authenticate);

/** 管理端仪表盘数据 */
router.get(
  '/overview',
  requireRole('admin'),
  asyncHandler(async (_req, res) => {
    res.json(ok(getOverview()));
  }),
);

export default router;
