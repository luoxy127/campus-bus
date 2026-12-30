<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { agentApi } from '@/api';
import type { AgentResult } from '@/api/types';

interface Bubble {
  role: 'user' | 'assistant';
  content: string;
  meta?: { mode: AgentResult['mode']; model: string; tools: string[] };
}

const open = ref(false);
const sending = ref(false);
const input = ref('');
const bubbles = ref<Bubble[]>([
  {
    role: 'assistant',
    content:
      '我是校车调度智能助手，可以查任务、看详情、做统计。试试下面的问题，或直接输入你想问的内容。',
  },
]);
const scroller = ref<HTMLElement>();

const quickAsks = [
  '现在有几条未处理的报警？',
  '本周一共有多少任务？',
  '今天的任务里哪些还没认定？',
  '进行中的任务现在到哪了？',
];

function scrollToBottom(): void {
  nextTick(() => {
    if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
  });
}

async function send(text?: string): Promise<void> {
  const message = (text ?? input.value).trim();
  if (!message || sending.value) return;
  input.value = '';
  bubbles.value.push({ role: 'user', content: message });
  scrollToBottom();
  sending.value = true;
  try {
    const history = bubbles.value
      .slice(0, -1)
      .slice(-6)
      .map((b) => ({ role: b.role, content: b.content }));
    const result = await agentApi.chat(message, history);
    bubbles.value.push({
      role: 'assistant',
      content: result.reply,
      meta: {
        mode: result.mode,
        model: result.model,
        tools: (result.toolCalls ?? []).map((t) => t.name),
      },
    });
  } catch (err) {
    bubbles.value.push({
      role: 'assistant',
      content: `出错了：${err instanceof Error ? err.message : '请求失败，请确认后端已启动'}`,
    });
  } finally {
    sending.value = false;
    scrollToBottom();
  }
}

function toolLabel(name: string): string {
  const map: Record<string, string> = {
    query_tasks: '查询任务',
    get_task_detail: '任务详情',
    get_task_stats: '任务统计',
  };
  return map[name] ?? name;
}

/** 把模型回复里的 **加粗** 和 `代码` 渲染出来（先转义，避免注入） */
function renderMd(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-slate-900">$1</strong>')
    .replace(
      /`([^`]+)`/g,
      '<code class="rounded bg-slate-100 px-1 py-0.5 text-[12px] text-slate-600">$1</code>',
    );
}
</script>

<template>
  <div class="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
    <!-- 抽屉面板 -->
    <div
      v-if="open"
      class="flex h-[520px] w-[360px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
    >
      <div class="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-white">
          <svg class="h-4.5 w-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M12 3v2m0 14v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M3 12h2m14 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke-linecap="round" />
            <circle cx="12" cy="12" r="3.2" />
          </svg>
        </div>
        <div class="min-w-0 flex-1 leading-tight">
          <p class="text-sm font-semibold text-slate-800">智能调度助手</p>
          <p class="text-[11px] text-slate-400">DeepSeek Agent · 可调用数据库工具</p>
        </div>
        <button class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" title="收起" @click="open = false">
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>

      <div ref="scroller" class="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4">
        <div v-for="(b, i) in bubbles" :key="i" class="flex" :class="b.role === 'user' ? 'justify-end' : 'justify-start'">
          <div
            class="max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap"
            :class="
              b.role === 'user'
                ? 'bg-brand text-white'
                : 'border border-slate-200 bg-white text-slate-700'
            "
          >
            <span v-if="b.role === 'user'">{{ b.content }}</span>
            <span v-else v-html="renderMd(b.content)"></span>
            <div v-if="b.meta" class="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
              <span
                class="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                :class="b.meta.mode === 'llm' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'"
              >
                {{ b.meta.mode === 'llm' ? b.meta.model : '规则兜底' }}
              </span>
              <span
                v-for="t in b.meta.tools"
                :key="t"
                class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500"
              >
                工具：{{ toolLabel(t) }}
              </span>
            </div>
          </div>
        </div>
        <p v-if="sending" class="text-[11px] text-slate-400">正在调用工具查询…</p>
      </div>

      <div class="border-t border-slate-100 px-3 pt-2 pb-3">
        <div class="mb-2 flex flex-wrap gap-1.5">
          <button
            v-for="q in quickAsks"
            :key="q"
            class="rounded-full border border-slate-200 px-2 py-1 text-[11px] text-slate-500 transition hover:border-brand hover:text-brand"
            :disabled="sending"
            @click="send(q)"
          >
            {{ q }}
          </button>
        </div>
        <div class="flex items-end gap-2">
          <textarea
            v-model="input"
            rows="1"
            class="max-h-24 flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-[13px] outline-none focus:border-brand"
            placeholder="问问任务、报警、统计…"
            @keydown.enter.exact.prevent="send()"
          />
          <button
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-white disabled:opacity-50"
            :disabled="sending || !input.trim()"
            @click="send()"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 12h14m-6-6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>

    <!-- 浮动按钮 -->
    <button
      class="flex h-12 items-center gap-2 rounded-full bg-brand px-4 text-sm font-medium text-white shadow-lg shadow-brand/30 transition hover:brightness-110"
      @click="open = !open"
    >
      <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.4 9 9 0 0 1-3.9-.9L3 20.5l1.6-4.6a8.3 8.3 0 0 1-1.1-4A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4z" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      {{ open ? '收起助手' : 'AI 助手' }}
    </button>
  </div>
</template>
