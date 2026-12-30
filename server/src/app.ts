import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { env, isAdminDistReady } from './config/env';
import { requestLogger, errorHandler, notFound } from './middleware/error';
import authRoutes from './modules/auth/routes';
import busRoutes from './modules/bus/routes';
import driverRoutes from './modules/driver/routes';
import routeRoutes from './modules/route/routes';
import taskRoutes from './modules/task/routes';
import alarmRoutes from './modules/alarm/routes';
import statsRoutes from './modules/stats/routes';
import agentRoutes from './modules/agent/routes';
import { isAgentEnabled } from './config/env';
export function createApp(): express.Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '12mb' }));
  app.use(requestLogger);

  // 签名图片静态访问
  app.use('/uploads/signatures', express.static(env.signatureDir));

  app.get('/api/health', (_req, res) => {
    res.json({
      code: 0,
      message: 'ok',
      data: {
        service: '校车接送任务管理系统 API',
        time: new Date().toISOString(),
        agent: isAgentEnabled() ? 'deepseek' : 'rule-fallback',
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/buses', busRoutes);
  app.use('/api/drivers', driverRoutes);
  app.use('/api/routes', routeRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/alarms', alarmRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/agent', agentRoutes);

  // 管理端静态托管：admin/dist 存在时，同端口（默认 3001）直接提供页面，
  // 前端用的是 history 路由，所以未命中的 GET 请求统一回 index.html。
  if (isAdminDistReady()) {
    app.use(
      express.static(env.adminDist, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            // Vite 产物文件名带 hash，可长期缓存
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.sendFile(path.join(env.adminDist, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
