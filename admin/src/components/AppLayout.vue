<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { alarmApi } from '@/api';
import { useAuthStore } from '@/stores/auth';
import { useToast } from '@/composables/useToast';
import AgentAssistant from '@/components/AgentAssistant.vue';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

const navItems: NavItem[] = [
  { path: '/dashboard', label: '运行总览', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
  {
    path: '/tasks',
    label: '接送任务',
    icon: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m-6 9 2 2 4-4',
  },
  {
    path: '/alarms',
    label: '报警中心',
    icon: 'M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-4-5.7V5a2 2 0 1 0-4 0v.3A6 6 0 0 0 6 11v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9',
  },
  {
    path: '/buses',
    label: '校车管理',
    icon: 'M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 13h18M7 18v2m10-2v2M7 10h.01M17 10h.01',
  },
  {
    path: '/drivers',
    label: '司机管理',
    icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8m13 14v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  },
  {
    path: '/routes',
    label: '路线管理',
    icon: 'M9 20l-5-2V4l5 2 6-2 5 2v14l-5-2-6 2zM9 6v14M15 4v14',
  },
];

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToast();

const pendingAlarms = ref(0);
const pageTitle = computed(() => String(route.meta.title ?? '管理端'));
const isActive = (path: string): boolean =>
  route.path === path || (path === '/tasks' && route.path.startsWith('/tasks/'));

let timer: number | undefined;

async function loadAlarmCount(): Promise<void> {
  try {
    const result = await alarmApi.list({ status: 'PENDING', page: 1, size: 1 });
    pendingAlarms.value = result.total;
  } catch {
    /* 静默失败，不打断主流程 */
  }
}

async function logout(): Promise<void> {
  auth.logout();
  toast.info('已退出登录');
  await router.replace('/login');
}

onMounted(() => {
  auth.refresh().catch(() => undefined);
  loadAlarmCount();
  timer = window.setInterval(loadAlarmCount, 20000);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
});
</script>

<template>
  <div class="min-h-screen bg-slate-100">
    <aside
      class="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex"
    >
      <div class="flex items-center gap-2.5 px-5 py-5">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" />
            <path d="M3 13h18M7 18v2m10-2v2" />
          </svg>
        </div>
        <div class="leading-tight">
          <p class="text-sm font-semibold text-slate-800">校车接送管理</p>
          <p class="text-[11px] text-slate-400">School Bus Dispatch</p>
        </div>
      </div>

      <nav class="mt-2 flex-1 space-y-1 px-3">
        <RouterLink
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition"
          :class="
            isActive(item.path)
              ? 'bg-brand-soft font-semibold text-brand'
              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
          "
        >
          <svg class="h-4.5 w-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
            <path :d="item.icon" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          {{ item.label }}
          <span
            v-if="item.path === '/alarms' && pendingAlarms > 0"
            class="ml-auto rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold text-white"
          >
            {{ pendingAlarms }}
          </span>
        </RouterLink>
      </nav>

      <div class="border-t border-slate-100 p-3">
        <div class="flex items-center gap-3 rounded-xl px-2 py-2">
          <div
            class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white"
          >
            {{ auth.displayName.slice(0, 1) || 'A' }}
          </div>
          <div class="min-w-0 flex-1 leading-tight">
            <p class="truncate text-xs font-semibold text-slate-700">{{ auth.displayName || '管理员' }}</p>
            <p class="truncate text-[11px] text-slate-400">后台管理端</p>
          </div>
          <button class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" title="退出登录" @click="logout">
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </aside>

    <div class="flex min-h-screen flex-col lg:ml-60">
      <header
        class="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-6 py-3 backdrop-blur"
      >
        <div>
          <h1 class="text-base font-semibold text-slate-800">{{ pageTitle }}</h1>
          <p class="text-[11px] text-slate-400">
            {{ new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }) }}
          </p>
        </div>
        <div class="flex items-center gap-3">
          <RouterLink
            to="/alarms"
            class="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50"
          >
            <svg class="h-4.5 w-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
              <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-4-5.7V5a2 2 0 1 0-4 0v.3A6 6 0 0 0 6 11v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span
              v-if="pendingAlarms > 0"
              class="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white"
            >
              {{ pendingAlarms }}
            </span>
          </RouterLink>
          <span class="hidden text-xs text-slate-400 sm:block">{{ auth.user?.username }}</span>
        </div>
      </header>

      <main class="flex-1 px-6 py-6">
        <RouterView />
      </main>
    </div>

    <AgentAssistant />
  </div>
</template>
