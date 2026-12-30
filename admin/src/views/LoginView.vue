<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useToast } from '@/composables/useToast';

const username = ref('admin');
const password = ref('admin123');
const loading = ref(false);
const errorMsg = ref('');

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const toast = useToast();

async function submit(): Promise<void> {
  errorMsg.value = '';
  if (!username.value.trim() || !password.value) {
    errorMsg.value = '请输入账号和密码';
    return;
  }
  loading.value = true;
  try {
    await auth.login(username.value.trim(), password.value);
    toast.success('登录成功');
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard';
    await router.replace(redirect);
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : '登录失败';
  } finally {
    loading.value = false;
  }
}

function fill(account: string): void {
  username.value = account;
  password.value = account === 'admin' ? 'admin123' : '123456';
}
</script>

<template>
  <div class="flex min-h-screen bg-slate-100">
    <div
      class="relative hidden flex-1 flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-blue-900 p-12 text-white lg:flex"
    >
      <div class="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
      <div class="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />

      <div class="relative">
        <div class="flex items-center gap-2.5">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 backdrop-blur">
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" />
              <path d="M3 13h18M7 18v2m10-2v2" />
            </svg>
          </div>
          <span class="text-sm font-semibold tracking-wide">校车接送任务管理系统</span>
        </div>

        <h1 class="mt-16 text-4xl font-bold leading-tight">
          一张地图看清<br />每一趟校车任务
        </h1>
        <p class="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
          任务创建与派发 · 扫码认定 · 路线跟踪与偏离报警 · 手写签名签退 · AI 智能查询，
          覆盖校车接送全流程。
        </p>
      </div>

      <ul class="relative space-y-3 text-sm text-slate-300">
        <li class="flex items-center gap-3">
          <span class="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500/20 text-blue-300">1</span>
          管理端：校车 / 司机 / 路线 / 任务 / 报警一体化
        </li>
        <li class="flex items-center gap-3">
          <span class="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500/20 text-blue-300">2</span>
          司机端：扫码认定、轨迹上报、偏离告警、签名完成
        </li>
        <li class="flex items-center gap-3">
          <span class="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500/20 text-blue-300">3</span>
          Agent：大模型调用数据库 API 回答任务问题
        </li>
      </ul>

      <p class="relative text-[11px] text-slate-500">Vue3 · TailwindCSS · Pinia · Node.js · TypeScript · SQLite</p>
    </div>

    <div class="flex w-full items-center justify-center px-6 py-12 lg:w-[480px]">
      <div class="w-full max-w-sm">
        <h2 class="text-2xl font-bold text-slate-800">管理员登录</h2>
        <p class="mt-1.5 text-sm text-slate-400">请使用后台管理员账号进入管理端</p>

        <form class="mt-8 space-y-4" @submit.prevent="submit">
          <div>
            <label class="label">账号</label>
            <input v-model="username" class="input" placeholder="请输入管理员账号" autocomplete="username" />
          </div>
          <div>
            <label class="label">密码</label>
            <input
              v-model="password"
              type="password"
              class="input"
              placeholder="请输入密码"
              autocomplete="current-password"
            />
          </div>

          <p v-if="errorMsg" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{{ errorMsg }}</p>

          <button type="submit" class="btn-primary w-full py-2.5" :disabled="loading">
            {{ loading ? '登录中…' : '登 录' }}
          </button>
        </form>

        <div class="mt-8 rounded-xl border border-dashed border-slate-200 bg-white/60 p-3 text-xs text-slate-500">
          <p class="font-medium text-slate-600">演示账号</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <button class="rounded-lg border border-slate-200 bg-white px-2 py-1 hover:border-brand hover:text-brand" @click="fill('admin')">
              admin / admin123
            </button>
            <button class="rounded-lg border border-slate-200 bg-white px-2 py-1 hover:border-brand hover:text-brand" @click="fill('driver1')">
              driver1 / 123456
            </button>
          </div>
          <p class="mt-2 text-[11px] text-slate-400">司机账号请在司机端 App 登录，管理端仅接受管理员身份。</p>
        </div>
      </div>
    </div>
  </div>
</template>
