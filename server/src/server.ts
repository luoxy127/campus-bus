import { createApp } from './app';
import { env, isAdminDistReady, isAgentEnabled } from './config/env';
import { ensureDefaultAdmin } from './db';

const app = createApp();

ensureDefaultAdmin();

app.listen(env.port, () => {
  console.log('==============================================');
  console.log(`  校车接送任务管理系统 API 已启动`);
  console.log(`  地址： http://localhost:${env.port}/api`);
  console.log(
    isAdminDistReady()
      ? `  管理端：http://localhost:${env.port}/（已托管 ${env.adminDist}）`
      : '  管理端：未托管（未找到 admin/dist，开发模式请用 vite 的 5173）',
  );
  console.log(`  数据库：${env.dbFile}`);
  console.log(`  AI Agent：${isAgentEnabled() ? `DeepSeek（${env.deepseekModel}）` : '规则兜底（未配置 DEEPSEEK_API_KEY）'}`);
  console.log('  默认账号：admin / admin123，driver1 / 123456');
  console.log('==============================================');
});
