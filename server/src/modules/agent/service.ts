import OpenAI from 'openai';
import { env, isAgentEnabled } from '../../config/env';
import type { AuthUser } from '../../types';
import { AGENT_TOOLS, executeTool } from './tools';

export interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface AgentChatResult {
  reply: string;
  mode: 'llm' | 'rule';
  tasks: unknown[];
  toolCalls: { name: string; args: unknown }[];
}

const weekdayNames = ['日', '一', '二', '三', '四', '五', '六'];

/** 系统提示词：注入“今天是哪天”，并明确要求相对时间用 dateRange 参数，避免模型自己算错日期 */
const buildSystemPrompt = (): string => {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `你是「校车接送任务管理系统」的智能助手，服务对象是校车司机和学校管理员。

今天是 ${today}（星期${weekdayNames[now.getDay()]}）。

## 能力
你可以调用数据库工具查询任务，工具包括 query_tasks（按状态/日期/关键词查任务）、get_task_detail（查单个任务详情）、get_task_stats（统计数量）。

## 规则
1. 用户问任务相关问题时，必须调用工具拿真实数据再回答，绝不编造任务编号、时间或车牌。
2. 涉及“今天”“明天”“昨天”“本周”“最近7天”等相对时间时，query_tasks 直接用 dateRange 参数（today / yesterday / tomorrow / thisWeek / last7days / all），不要自己推算日期。
3. 数据范围已按身份隔离，你只能看到当前用户有权查看的任务。
4. 用简洁中文回答；涉及多个任务时用有序列表，每条写清：任务编号、状态、时间、车辆、路线。
5. 状态用中文表述：待认定 / 已认定 / 进行中 / 已完成 / 已取消。
6. 如果工具没有查到数据，直接说明“没有符合条件的任务”，并给出可选的查询建议（例如按进行中、按最近7天）。
7. 如果问题需要工具没有覆盖的数据（例如司机任务排行、车辆真实位置），不要编造，直接说明可以到「运行总览」页看排行/趋势、到「任务详情」页看地图跟踪；也不要把这种情况说成“身份权限限制”。
8. 不要输出 JSON 原文，不要把工具返回的原始字段名直接抛给用户。`;
};

export const createClient = (): OpenAI =>
  new OpenAI({ apiKey: env.deepseekApiKey, baseURL: env.deepseekBaseUrl });

const statusText: Record<string, string> = {
  ASSIGNED: '待认定',
  CONFIRMED: '已认定',
  RUNNING: '进行中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
};

const pad = (n: number): string => String(n).padStart(2, '0');
const fmtDate = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 判断今天/明天/昨天/本周等中文时间词，返回日期区间 */
function parseDateRange(message: string): { dateFrom?: string; dateTo?: string } {
  const now = new Date();
  if (/今天|今日/.test(message)) {
    return { dateFrom: fmtDate(now), dateTo: fmtDate(now) };
  }
  if (/明天|明日/.test(message)) {
    const t = new Date(now);
    t.setDate(t.getDate() + 1);
    return { dateFrom: fmtDate(t), dateTo: fmtDate(t) };
  }
  if (/昨天|昨日/.test(message)) {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { dateFrom: fmtDate(y), dateTo: fmtDate(y) };
  }
  if (/本周|这周/.test(message)) {
    const day = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { dateFrom: fmtDate(monday), dateTo: fmtDate(sunday) };
  }
  return {};
}

/** 无 API Key / 模型异常时的规则兜底：保证 AI 页面在答辩现场也能演示 */
async function ruleAnswer(message: string, user: AuthUser): Promise<AgentChatResult> {
  const driverId = user.role === 'driver' ? user.driverId ?? -1 : undefined;
  const range = parseDateRange(message);

  let status: string | undefined;
  if (/待认定|未认定|没认定/.test(message)) status = 'ASSIGNED';
  else if (/已认定/.test(message)) status = 'CONFIRMED';
  else if (/进行中|正在跑|正在执行/.test(message)) status = 'RUNNING';
  else if (/已完成|跑完|结束/.test(message)) status = 'COMPLETED';
  else if (/已取消|取消/.test(message)) status = 'CANCELLED';

  const wantsStats = /统计|多少|几个|数量|几条/.test(message);
  const codeMatch = message.match(/TSK\d{8}\d{3}/i);

  if (codeMatch) {
    const result = await executeTool('get_task_detail', { code: codeMatch[0].toUpperCase() }, user);
    const payload = result.payload as Record<string, unknown>;
    if (payload.error) return { reply: String(payload.error), mode: 'rule', tasks: [], toolCalls: [] };
    const bus = payload.bus as { plate_no?: string } | undefined;
    const route = payload.route as { name?: string } | undefined;
    const lines = [
      `任务 ${payload.code}：${payload.statusText}`,
      `时间：${payload.startTime} ~ ${payload.endTime}`,
      `车辆：${bus?.plate_no ?? '-'}　路线：${route?.name ?? '-'}`,
      `轨迹点：${payload.trackPoints} 个，其中偏离 ${payload.offRoutePoints} 个，报警 ${payload.alarms} 次`,
      `签名：${payload.signed ? '已签署' : '未签署'}`,
    ];
    return { reply: lines.join('\n'), mode: 'rule', tasks: [], toolCalls: [] };
  }

  if (wantsStats && !status) {
    const result = await executeTool('get_task_stats', { days: 7 }, user);
    const payload = result.payload as {
      总数?: number;
      各状态?: Record<string, number>;
      今日任务?: number;
    };
    const detail = Object.entries(payload.各状态 ?? {})
      .map(([k, v]) => `${k} ${v} 个`)
      .join('，');
    return {
      reply: `你当前共 ${payload.总数 ?? 0} 个任务（${detail || '暂无数据'}），今日任务 ${payload.今日任务 ?? 0} 个。`,
      mode: 'rule',
      tasks: [],
      toolCalls: [],
    };
  }

  const result = await executeTool(
    'query_tasks',
    { status, ...range, keyword: undefined, limit: 10 },
    user,
  );
  const tasks = (result.tasks ?? []) as {
    code: string;
    statusText: string;
    startTime: string;
    bus: string;
    route: string;
  }[];

  if (tasks.length === 0) {
    return {
      reply: '没有符合条件的任务。可以试试问“我今天的任务”或“进行中的任务”。',
      mode: 'rule',
      tasks: [],
      toolCalls: [{ name: 'query_tasks', args: { status, ...range } }],
    };
  }

  const title = [range.dateFrom ? `${range.dateFrom} ` : '', status ? statusText[status] : '', '任务']
    .join('')
    .trim();
  const lines = tasks.map(
    (t, i) => `${i + 1}. ${t.code}｜${t.statusText}｜${t.startTime}｜${t.bus}｜${t.route}`,
  );
  return {
    reply: `${title}共 ${tasks.length} 个：\n${lines.join('\n')}`,
    mode: 'rule',
    tasks,
    toolCalls: [{ name: 'query_tasks', args: { status, ...range } }],
  };
}

export async function chatWithAgent(
  message: string,
  user: AuthUser,
  history: ChatHistoryItem[] = [],
): Promise<AgentChatResult> {
  if (!isAgentEnabled()) {
    return ruleAnswer(message, user);
  }

  try {
    const client = createClient();
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: buildSystemPrompt() },
      ...history.slice(-8).map((item) => ({ role: item.role, content: item.content }) as const),
      { role: 'user', content: message },
    ];

    const collectedTasks: unknown[] = [];
    const toolCalls: { name: string; args: unknown }[] = [];

    for (let round = 0; round < 5; round += 1) {
      const completion = await client.chat.completions.create({
        model: env.deepseekModel,
        messages,
        tools: AGENT_TOOLS,
        temperature: 0.2,
      });

      const reply = completion.choices[0]?.message;
      if (!reply) break;

      if (reply.tool_calls && reply.tool_calls.length > 0) {
        messages.push({
          role: 'assistant',
          content: reply.content ?? '',
          tool_calls: reply.tool_calls,
        });

        for (const call of reply.tool_calls) {
          if (call.type !== 'function') continue;
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
          } catch {
            args = {};
          }
          const result = await executeTool(call.function.name, args, user);
          if (result.tasks) collectedTasks.push(...result.tasks);
          toolCalls.push({ name: call.function.name, args });
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            content: JSON.stringify(result.payload),
          });
        }
        continue;
      }

      return {
        reply: reply.content?.trim() || '我没有查到相关内容，请换个说法试试。',
        mode: 'llm',
        tasks: collectedTasks,
        toolCalls,
      };
    }

    // 超过轮次限制：用规则兜底总结
    return ruleAnswer(message, user);
  } catch (err) {
    console.warn('[agent] 大模型调用失败，降级为规则解析：', err instanceof Error ? err.message : err);
    return ruleAnswer(message, user);
  }
}
