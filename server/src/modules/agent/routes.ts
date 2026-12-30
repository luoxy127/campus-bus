import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { HttpError, asyncHandler, ok, requireString } from '../../utils/response';
import { isAgentEnabled } from '../../config/env';
import { chatWithAgent, type ChatHistoryItem } from './service';

const router = Router();
router.use(authenticate);

/** AI 智能查询：司机问自己的任务，管理员问全量任务 */
router.post(
  '/chat',
  asyncHandler(async (req, res) => {
    const message = requireString(req.body?.message, '提问内容');
    if (!req.user) throw new HttpError(401, '未登录');

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history: ChatHistoryItem[] = rawHistory
      .filter(
        (item: unknown): item is ChatHistoryItem =>
          typeof item === 'object' &&
          item !== null &&
          ['user', 'assistant'].includes((item as ChatHistoryItem).role) &&
          typeof (item as ChatHistoryItem).content === 'string',
      )
      .slice(-8);

    const result = await chatWithAgent(message, req.user, history);
    res.json(
      ok({
        ...result,
        model: isAgentEnabled() ? 'deepseek' : 'rule-fallback',
      }),
    );
  }),
);

/** Agent 可用工具清单（演示/文档用） */
router.get(
  '/tools',
  asyncHandler(async (_req, res) => {
    res.json(
      ok({
        enabled: isAgentEnabled(),
        tools: ['query_tasks', 'get_task_detail', 'get_task_stats'],
      }),
    );
  }),
);

export default router;
